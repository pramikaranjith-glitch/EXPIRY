import json
import threading
import time
import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..config import (
    BAND_JERRY_HANDLE,
    BAND_POLL_INTERVAL_SECONDS,
    BAND_REST_URL,
    BAND_ROOM_ID,
    BAND_TASK_TIMEOUT_SECONDS,
    BAND_TOM_HANDLE,
)
from ..database import SessionLocal, get_db
from ..models import AgentCollaboration, Decision, Dependency, Evidence, Memory, utcnow
from ..schemas import CollaborationRunRequest
from ..services.band_service import (
    BandClient,
    band_client,
    build_collaboration_prompt,
    clean_band_text,
    compute_request_fingerprint,
    normalize_handle,
    parse_jerry_response,
    parse_tom_response,
    sanitize_error_text,
)
from ..services.hindsight_service import hindsight

router = APIRouter(prefix="/api/collaboration", tags=["collaboration"])


def _safe_json_loads(raw: str | None, default):
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default


def collaboration_dict(c: AgentCollaboration) -> dict:
    return {
        "task_id": c.id,
        "memory_id": c.memory_id,
        "evidence_id": c.evidence_id,
        "band_room_id": c.band_room_id,
        "band_room_url": c.band_room_url,
        "status": c.status,
        "tom_handle": c.tom_handle,
        "jerry_handle": c.jerry_handle,
        "outbound_message_id": c.outbound_message_id,
        "tom_message_id": c.tom_message_id,
        "jerry_message_id": c.jerry_message_id,
        "tom_report": _safe_json_loads(c.tom_report_json, None),
        "jerry_report": _safe_json_loads(c.jerry_report_json, None),
        "timeline": _safe_json_loads(c.timeline_json, []),
        "hindsight_sync_status": c.hindsight_sync_status,
        "error_detail": c.error_detail,
        "duration_ms": c.duration_ms,
        "created_at": c.created_at,
        "started_at": c.started_at,
        "completed_at": c.completed_at,
    }


def _collect_memory_context(db: Session, memory: Memory, extra_evidence: str | None = None):
    evidence_rows = db.scalars(
        select(Evidence).where(Evidence.memory_id == memory.id).order_by(Evidence.observation_at.desc())
    ).all()

    all_memories = {m.id: m for m in db.scalars(select(Memory)).all()}
    all_decisions = {d.id: d for d in db.scalars(select(Decision)).all()}

    # Include direct + indirect dependencies safely (cycle-protected)
    collected_deps = []
    seed_ids = [memory.id]
    direct_check = db.scalars(select(Dependency).where(Dependency.source_memory_id == memory.id)).all()
    if not direct_check:
        # If this memory superseded an earlier version that holds the dependency edges,
        # traverse ancestor lineage safely so downstream impact context is not lost.
        ancestor_visited = {memory.id}
        curr_ids = [memory.id]
        while curr_ids:
            preds = db.scalars(select(Memory).where(Memory.superseded_by.in_(curr_ids))).all()
            next_ids = []
            for pred in preds:
                if pred.id not in ancestor_visited:
                    ancestor_visited.add(pred.id)
                    next_ids.append(pred.id)
                    if db.scalars(select(Dependency).where(Dependency.source_memory_id == pred.id)).first():
                        seed_ids.append(pred.id)
            curr_ids = next_ids

    visited = set(seed_ids)
    queue = list(seed_ids)
    seen_dep_ids: set[str] = set()
    while queue:
        src = queue.pop(0)
        for dep in db.scalars(select(Dependency).where(Dependency.source_memory_id == src)).all():
            if dep.id in seen_dep_ids:
                continue
            seen_dep_ids.add(dep.id)
            tgt = dep.dependent_memory_or_decision_id
            if tgt in all_decisions:
                t_type, t_label = "decision", all_decisions[tgt].title
            elif tgt in all_memories:
                t_type, t_label = "memory", all_memories[tgt].title
            else:
                t_type, t_label = "unknown", tgt
            collected_deps.append(
                {
                    "id": dep.id,
                    "source_memory_id": dep.source_memory_id,
                    "target_id": tgt,
                    "target_type": t_type,
                    "target_label": t_label,
                    "relationship_type": dep.relationship_type,
                    "impact_severity": dep.impact_severity,
                }
            )
            if tgt in all_memories and tgt not in visited:
                visited.add(tgt)
                queue.append(tgt)

    mem_dict = {c.name: getattr(memory, c.name) for c in memory.__table__.columns}
    ev_dicts = [{c.name: getattr(e, c.name) for c in e.__table__.columns} for e in evidence_rows]
    memory_label_to_id = {m.title.strip().lower(): m.id for m in all_memories.values() if m.title}
    decision_label_to_id = {d.title.strip().lower(): d.id for d in all_decisions.values() if d.title}
    return (
        mem_dict,
        ev_dicts,
        collected_deps,
        set(all_memories.keys()),
        set(all_decisions.keys()),
        memory_label_to_id,
        decision_label_to_id,
    )


def execute_collaboration_task(
    task_id: str,
    db: Session,
    *,
    client: BandClient = band_client,
    extra_evidence: str | None = None,
    poll_interval: float = BAND_POLL_INTERVAL_SECONDS,
    timeout_seconds: float = BAND_TASK_TIMEOUT_SECONDS,
) -> AgentCollaboration:
    """Execute a persisted Band collaboration task synchronously (used both in worker threads and tests)."""
    task = db.get(AgentCollaboration, task_id)
    if not task:
        raise ValueError(f"Collaboration task {task_id} not found")
    memory = db.get(Memory, task.memory_id)
    if not memory:
        task.status = "failed"
        task.error_detail = "Associated memory record no longer exists."
        task.completed_at = utcnow()
        db.commit()
        return task

    started = utcnow()
    t0 = time.monotonic()
    task.status = "running"
    task.started_at = started
    task.error_detail = None
    db.commit()

    try:
        if not client.configured:
            raise RuntimeError("Band API key is not configured on the server (set BAND_API_KEY in backend/.env).")

        tom_peer = client.find_peer_by_handle(task.tom_handle)
        jerry_peer = client.find_peer_by_handle(task.jerry_handle)
        if not tom_peer:
            raise RuntimeError(f"Band peer {task.tom_handle} was not found for the configured account.")
        if not jerry_peer:
            raise RuntimeError(f"Band peer {task.jerry_handle} was not found for the configured account.")

        (
            mem_dict,
            ev_dicts,
            collected_deps,
            valid_mem_ids,
            valid_dec_ids,
            memory_label_to_id,
            decision_label_to_id,
        ) = _collect_memory_context(db, memory, extra_evidence=extra_evidence)

        room_id = BAND_ROOM_ID.strip() if BAND_ROOM_ID.strip() else ""
        if not room_id:
            room = client.create_chat_room(f"EXPIRY Collaboration · {memory.title[:60]}")
            room_id = str(room.get("id") or "")
            if not room_id:
                raise RuntimeError("Band did not return a chatroom ID.")
            client.add_participant(room_id, str(tom_peer["id"]))
            client.add_participant(room_id, str(jerry_peer["id"]))

        task.band_room_id = room_id
        task.band_room_url = f"{BAND_REST_URL}/chats/{room_id}"
        db.commit()

        prompt = build_collaboration_prompt(
            task_id=task.id,
            memory=mem_dict,
            evidence_list=ev_dicts,
            dependencies=collected_deps,
            tom_handle=task.tom_handle,
            jerry_handle=task.jerry_handle,
            extra_evidence=extra_evidence,
        )
        sent = client.send_message(
            room_id,
            prompt,
            mentions=[{"id": str(tom_peer["id"]), "handle": str(tom_peer.get("handle") or normalize_handle(task.tom_handle))}],
        )
        outbound_id = str(sent.get("id") or "")
        task.outbound_message_id = outbound_id or None
        db.commit()

        tom_id = str(tom_peer["id"])
        jerry_id = str(jerry_peer["id"])
        tom_norm = normalize_handle(task.tom_handle)
        jerry_norm = normalize_handle(task.jerry_handle)
        mention_map: dict[str, str] = {
            tom_id: f"@{tom_norm.split('/')[-1]}",
            jerry_id: f"@{jerry_norm.split('/')[-1]}",
        }

        tom_msg = None
        jerry_msg = None
        timeline: list[dict] = []
        deadline = time.monotonic() + max(1.0, timeout_seconds)
        seen_ids: set[str] = set()
        max_polls = max(2, int(timeout_seconds / max(0.05, poll_interval)) + 5)

        for _ in range(max_polls):
            messages = client.list_messages(room_id, limit=100)
            # Chronological order (Band list_my_chat_messages returns newest-first)
            ordered = sorted(messages, key=lambda m: str(m.get("inserted_at") or ""))
            for msg in ordered:
                mid = str(msg.get("id") or "")
                content = str(msg.get("content") or "")
                sender_id = str(msg.get("sender_id") or "")
                sender_name = str(msg.get("sender_name") or "")
                if sender_id and sender_name and sender_id not in mention_map:
                    mention_map[sender_id] = f"@{sender_name.strip().lower().replace(' ', '_')}"
                if mid and mid not in seen_ids:
                    seen_ids.add(mid)
                    timeline.append(
                        {
                            "id": mid,
                            "sender_id": sender_id,
                            "sender_name": sender_name or ("EXPIRY" if mid == outbound_id else "Participant"),
                            "sender_type": str(msg.get("sender_type") or ""),
                            "content": clean_band_text(content, mention_map),
                            "inserted_at": msg.get("inserted_at"),
                        }
                    )
                if mid == outbound_id:
                    continue
                is_tom = sender_id == tom_id or tom_norm.split("/")[-1] in sender_name.lower()
                is_jerry = sender_id == jerry_id or jerry_norm.split("/")[-1] in sender_name.lower()
                # Correlate responses matching this task_id (or sent in this task's room after outbound prompt)
                if is_tom and (task.id in content or not BAND_ROOM_ID):
                    tom_msg = msg
                elif is_jerry and (task.id in content or not BAND_ROOM_ID):
                    jerry_msg = msg

            cleaned_timeline = [
                {**item, "content": clean_band_text(str(item.get("content") or ""), mention_map)}
                for item in timeline
            ]
            task.timeline_json = json.dumps(cleaned_timeline)
            if tom_msg and jerry_msg:
                break
            if time.monotonic() >= deadline:
                break
            db.commit()
            time.sleep(max(0.01, poll_interval))

        cleaned_timeline = [
            {**item, "content": clean_band_text(str(item.get("content") or ""), mention_map)}
            for item in timeline
        ]

        if not tom_msg or not jerry_msg:
            missing = []
            if not tom_msg:
                missing.append(task.tom_handle)
            if not jerry_msg:
                missing.append(task.jerry_handle)
            task.status = "timed_out"
            task.error_detail = f"Timed out waiting for Band agent response from: {', '.join(missing)}"
            task.completed_at = utcnow()
            task.duration_ms = int((time.monotonic() - t0) * 1000)
            task.timeline_json = json.dumps(cleaned_timeline)
            if tom_msg:
                task.tom_message_id = str(tom_msg.get("id") or "")
                task.tom_report_json = parse_tom_response(
                    str(tom_msg.get("content") or ""), task.id, mention_map=mention_map
                ).model_dump_json()
            if jerry_msg:
                task.jerry_message_id = str(jerry_msg.get("id") or "")
                task.jerry_report_json = parse_jerry_response(
                    str(jerry_msg.get("content") or ""),
                    task.id,
                    valid_mem_ids,
                    valid_dec_ids,
                    mention_map=mention_map,
                    memory_label_to_id=memory_label_to_id,
                    decision_label_to_id=decision_label_to_id,
                ).model_dump_json()
            db.commit()
            return task

        tom_report = parse_tom_response(
            str(tom_msg.get("content") or ""), task.id, mention_map=mention_map
        )
        jerry_report = parse_jerry_response(
            str(jerry_msg.get("content") or ""),
            task.id,
            valid_mem_ids,
            valid_dec_ids,
            mention_map=mention_map,
            memory_label_to_id=memory_label_to_id,
            decision_label_to_id=decision_label_to_id,
        )
        task.tom_message_id = str(tom_msg.get("id") or "")
        task.jerry_message_id = str(jerry_msg.get("id") or "")
        task.tom_report_json = tom_report.model_dump_json()
        task.jerry_report_json = jerry_report.model_dump_json()
        task.timeline_json = json.dumps(cleaned_timeline)

        # Retain verified collaboration outcome in Hindsight (never failing collaboration if Hindsight errors)
        try:
            hindsight_summary = (
                f"EXPIRY Band collaboration task={task.id} memory={memory.id} category={memory.category} "
                f"tom_verdict={tom_report.verdict} contradicts={tom_report.contradicts_current_claim} "
                f"jerry_severity={jerry_report.severity} affected_decisions={len(jerry_report.affected_decision_ids)}: "
                f"{tom_report.rationale[:240]} | Impact: {jerry_report.impact_summary[:240]}"
            )
            hindsight.retain_memory(
                hindsight_summary,
                document_id=f"collab-{task.id}",
                metadata={"expiry_memory_id": memory.id, "task_id": task.id, "band_room_id": room_id},
            )
            task.hindsight_sync_status = "synced"
        except Exception as exc:
            task.hindsight_sync_status = f"failed:{type(exc).__name__}"

        task.status = "completed"
        task.completed_at = utcnow()
        task.duration_ms = int((time.monotonic() - t0) * 1000)
        db.commit()
        return task
    except Exception as exc:
        task.status = "failed"
        task.error_detail = sanitize_error_text(str(exc), client.api_key)
        task.completed_at = utcnow()
        task.duration_ms = int((time.monotonic() - t0) * 1000)
        db.commit()
        return task


def _run_in_background(task_id: str, extra_evidence: str | None) -> None:
    db = SessionLocal()
    try:
        execute_collaboration_task(task_id, db, extra_evidence=extra_evidence)
    finally:
        db.close()


@router.get("/status")
def collaboration_status():
    return band_client.check_status()


@router.get("")
def list_collaborations(memory_id: str | None = None, db: Session = Depends(get_db)):
    q = select(AgentCollaboration).order_by(AgentCollaboration.created_at.desc())
    if memory_id:
        q = q.where(AgentCollaboration.memory_id == memory_id)
    rows = db.scalars(q.limit(50)).all()
    return {"items": [collaboration_dict(r) for r in rows]}


@router.get("/{task_id}")
def get_collaboration(task_id: str, db: Session = Depends(get_db)):
    task = db.get(AgentCollaboration, task_id)
    if not task:
        raise HTTPException(404, "Collaboration task not found")
    return collaboration_dict(task)


@router.post("/run")
def run_collaboration(data: CollaborationRunRequest, db: Session = Depends(get_db)):
    memory = db.get(Memory, data.memory_id)
    if not memory:
        raise HTTPException(404, "Memory not found")

    fingerprint = compute_request_fingerprint(data.memory_id, data.evidence_id, data.evidence_content)
    cutoff = utcnow() - timedelta(minutes=2)
    existing = db.scalars(
        select(AgentCollaboration)
        .where(
            AgentCollaboration.request_fingerprint == fingerprint,
            AgentCollaboration.status.in_(("pending", "running", "completed")),
            AgentCollaboration.created_at >= cutoff,
        )
        .order_by(AgentCollaboration.created_at.desc())
        .limit(1)
    ).first()
    if existing and not data.force:
        return {**collaboration_dict(existing), "duplicate": True}

    task = AgentCollaboration(
        id=str(uuid.uuid4()),
        memory_id=data.memory_id,
        evidence_id=data.evidence_id,
        request_fingerprint=fingerprint,
        status="pending",
        tom_handle=BAND_TOM_HANDLE,
        jerry_handle=BAND_JERRY_HANDLE,
    )
    db.add(task)
    db.commit()

    if data.wait:
        execute_collaboration_task(task.id, db, extra_evidence=data.evidence_content)
        db.refresh(task)
        return collaboration_dict(task)

    threading.Thread(
        target=_run_in_background,
        args=(task.id, data.evidence_content),
        daemon=True,
    ).start()
    return collaboration_dict(task)


@router.post("/{task_id}/retry")
def retry_collaboration(task_id: str, wait: bool = False, db: Session = Depends(get_db)):
    old_task = db.get(AgentCollaboration, task_id)
    if not old_task:
        raise HTTPException(404, "Collaboration task not found")
    new_task = AgentCollaboration(
        id=str(uuid.uuid4()),
        memory_id=old_task.memory_id,
        evidence_id=old_task.evidence_id,
        request_fingerprint=old_task.request_fingerprint,
        status="pending",
        tom_handle=old_task.tom_handle,
        jerry_handle=old_task.jerry_handle,
    )
    db.add(new_task)
    db.commit()

    if wait:
        execute_collaboration_task(new_task.id, db)
        db.refresh(new_task)
        return collaboration_dict(new_task)

    threading.Thread(target=_run_in_background, args=(new_task.id, None), daemon=True).start()
    return collaboration_dict(new_task)
