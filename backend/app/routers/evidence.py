import re
import uuid
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Evidence, Memory, Decision, Dependency, ValidationEvent, utcnow
from ..schemas import EvidenceCreate
from ..services.contradiction_engine import assess_evidence
from ..services.hindsight_service import hindsight

router = APIRouter(prefix="/api/evidence", tags=["evidence"])


def evidence_dict(e: Evidence):
    return {c.name: getattr(e, c.name) for c in e.__table__.columns}


def propagate(db: Session, memory_id: str):
    affected_decisions = set()
    affected_memories = set()
    paths = []
    visited_edges = set()

    def walk(source, path):
        key = tuple(path)
        if key in visited_edges:
            return
        visited_edges.add(key)
        for dep in db.scalars(select(Dependency).where(Dependency.source_memory_id == source)).all():
            target = dep.dependent_memory_or_decision_id
            if target == memory_id:
                continue
            target_path = path + [target]
            paths.append(target_path)
            decision = db.get(Decision, target)
            if decision:
                decision.status = "at_risk"
                affected_decisions.add(target)
            else:
                affected_memories.add(target)
            if target not in path:
                walk(target, target_path)

    walk(memory_id, [memory_id])
    return sorted(affected_decisions), sorted(affected_memories), paths


@router.post("")
def create_evidence(data: EvidenceCreate, db: Session = Depends(get_db)):
    memory = db.get(Memory, data.memory_id)
    if not memory:
        raise HTTPException(404, "Memory not found")

    duplicate = db.scalars(select(Evidence).where(
        Evidence.memory_id == data.memory_id,
        Evidence.content == data.content,
        Evidence.source == data.source,
    ).limit(1)).first()
    if duplicate:
        replacement_id = memory.superseded_by
        return {**evidence_dict(duplicate), "duplicate": True,
                "replacement_memory_id": replacement_id,
                "message": "Equivalent evidence already submitted"}

    evidence = Evidence(id=str(uuid.uuid4()), memory_id=data.memory_id, content=data.content, source=data.source,
                        reliability=data.reliability, observation_at=data.observation_at or utcnow(),
                        effective_at=data.effective_at, evidence_type=data.evidence_type)
    assessment, explanation = assess_evidence(memory, evidence)

    replacement_value = data.replacement_value
    if not replacement_value:
        versions = re.findall(r"\bv\d+(?:\.\d+)*\b", data.content, flags=re.I)
        candidates = [v for v in versions if memory.value and v.lower() != memory.value.lower()]
        replacement_value = candidates[-1] if candidates else None

    explicit_replacement = bool(replacement_value and (memory.subject or "").lower() in data.content.lower())
    if explicit_replacement and data.reliability >= 70:
        assessment, explanation = "confirmed", (
            f"Reliable evidence replaces {memory.value or 'the remembered value'} with "
            f"{replacement_value} for {memory.subject or memory.title}.")

    evidence.contradiction_assessment = assessment
    evidence.assessment_explanation = explanation
    evidence.verification_status = "confirmed" if assessment == "confirmed" and evidence.reliability >= 70 else "pending"
    db.add(evidence)
    db.flush()

    replacement_id = None
    hindsight_sync = "not_attempted"
    affected_decisions: list[str] = []
    affected_memories: list[str] = []
    if assessment == "confirmed" and evidence.reliability >= 70 and replacement_value:
        if memory.superseded_by:
            replacement_id = memory.superseded_by
        else:
            previous_status = memory.status
            now = utcnow()
            replacement = Memory(
                id=str(uuid.uuid4()), title=f"{memory.title} (replacement)",
                content=data.replacement_content or f"{memory.subject or memory.title}: "
                       f"{memory.predicate or 'replacement'} is {replacement_value}.",
                category=memory.category, subject=memory.subject, predicate=memory.predicate,
                value=replacement_value, source=data.source or memory.source,
                source_reliability=data.reliability, created_at=now, last_verified_at=now,
                next_verification_at=now + timedelta(days=memory.revalidation_interval_days or 30),
                revalidation_interval_days=memory.revalidation_interval_days,
                expires_at=None, validity_score=90, confidence_score=data.reliability,
                status="valid", version=memory.version + 1, sync_status="pending")
            db.add(replacement)
            db.flush()
            replacement_id = replacement.id
            memory.status = "superseded"
            memory.superseded_by = replacement.id
            db.add(ValidationEvent(id=str(uuid.uuid4()), memory_id=memory.id,
                                   previous_status=previous_status, resulting_status="superseded",
                                   validation_outcome="contradiction_confirmed",
                                   reason=explanation))
            affected_decisions, affected_memories, _paths = propagate(db, memory.id)
        try:
            hindsight.retain_new_evidence(
                f"EXPIRY replacement {memory.id}->{replacement_id} category={memory.category} "
                f"contradiction confirmed outdated prior claim: {data.replacement_content or data.content}",
                document_id=replacement_id,
                metadata={"expiry_memory_id": replacement_id, "previous_memory_id": memory.id, "category": memory.category})
            replacement = db.get(Memory, replacement_id)
            if replacement:
                replacement.sync_status = "synced"
            hindsight_sync = "synced"
        except Exception as exc:
            replacement = db.get(Memory, replacement_id)
            if replacement:
                replacement.sync_status = "failed"
            hindsight_sync = f"failed:{type(exc).__name__}"
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise
    if not affected_decisions and not affected_memories and (assessment == "confirmed" and evidence.reliability >= 70 and replacement_value):
        affected_decisions, affected_memories, _paths = propagate(db, memory.id)
    return {**evidence_dict(evidence), "replacement_memory_id": replacement_id,
            "hindsight_sync": hindsight_sync,
            "affected_decisions": affected_decisions,
            "affected_memories": affected_memories}


@router.get("")
def list_evidence(memory_id: str | None = None, db: Session = Depends(get_db)):
    q = select(Evidence)
    if memory_id:
        q = q.where(Evidence.memory_id == memory_id)
    return {"items": [evidence_dict(e) for e in db.scalars(q).all()]}


@router.get("/{evidence_id}")
def get_evidence(evidence_id: str, db: Session = Depends(get_db)):
    evidence = db.get(Evidence, evidence_id)
    if not evidence:
        raise HTTPException(404, "Evidence not found")
    return evidence_dict(evidence)
