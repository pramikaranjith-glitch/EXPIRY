import uuid
from datetime import timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Memory, ValidationEvent, LearningProfile, utcnow
from ..schemas import MemoryCreate, MemoryPatch, RecallRequest
from ..services.expiry_engine import calculate_expiry
from ..services.hindsight_service import hindsight

router = APIRouter(prefix="/api/memories", tags=["memories"])


def memory_dict(m: Memory):
    return {c.name: getattr(m, c.name) for c in m.__table__.columns}


@router.get("")
def list_memories(status: str | None = None, category: str | None = None, limit: int = Query(100, ge=1, le=1000), offset: int = 0, db: Session = Depends(get_db)):
    q = select(Memory)
    if status:
        q = q.where(Memory.status == status)
    if category:
        q = q.where(Memory.category.ilike(category))
    rows = db.scalars(q.offset(offset).limit(limit)).all()
    return {"items": [memory_dict(m) for m in rows], "count": len(rows)}


@router.post("")
def create_memory(data: MemoryCreate, db: Session = Depends(get_db)):
    mid = str(uuid.uuid4())
    profile = db.get(LearningProfile, data.category.lower())
    interval = profile.current_recommended_interval if profile else data.revalidation_interval_days
    now = utcnow()
    m = Memory(id=mid, title=data.title, content=data.content, category=data.category.lower(),
               subject=data.subject, predicate=data.predicate, value=data.value, source=data.source,
               source_reliability=data.source_reliability, revalidation_interval_days=interval,
               expires_at=data.expires_at, last_verified_at=now if data.verified else None,
               next_verification_at=(now + timedelta(days=interval)) if data.verified else None,
               status="valid" if data.verified else "unverified", sync_status="pending")
    db.add(m)
    db.commit()
    try:
        hindsight.retain_memory(f"EXPIRY memory {m.title}: {m.content}",
                                document_id=m.id, metadata={"expiry_memory_id": m.id})
        m.sync_status = "synced"
    except Exception:
        m.sync_status = "failed"
    db.commit()
    return memory_dict(m)


@router.get("/{memory_id}")
def get_memory(memory_id: str, db: Session = Depends(get_db)):
    m = db.get(Memory, memory_id)
    if not m:
        raise HTTPException(404, "Memory not found")
    result = memory_dict(m)
    result["expiry"] = calculate_expiry(m)
    return result


@router.patch("/{memory_id}")
def patch_memory(memory_id: str, data: MemoryPatch, db: Session = Depends(get_db)):
    m = db.get(Memory, memory_id)
    if not m:
        raise HTTPException(404, "Memory not found")
    for key, value in data.model_dump(exclude_unset=True).items():
        setattr(m, key, value)
    db.commit()
    return memory_dict(m)


@router.post("/{memory_id}/validate")
def validate_memory(memory_id: str, outcome: str = "success", reason: str = "", db: Session = Depends(get_db)):
    m = db.get(Memory, memory_id)
    if not m:
        raise HTTPException(404, "Memory not found")
    cutoff = utcnow() - timedelta(minutes=5)
    duplicate = db.scalars(select(ValidationEvent).where(
        ValidationEvent.memory_id == m.id,
        ValidationEvent.validation_outcome == outcome,
        ValidationEvent.reason == reason,
        ValidationEvent.timestamp >= cutoff,
    ).limit(1)).first()
    if duplicate:
        return {"duplicate": True, "memory": memory_dict(m), "validation_event_id": duplicate.id}
    previous = m.status
    now = utcnow()
    m.last_verified_at = now
    m.status = "valid" if outcome == "success" else "at_risk"
    m.next_verification_at = now + timedelta(days=m.revalidation_interval_days if outcome == "success" else max(1, m.revalidation_interval_days // 2))
    event = ValidationEvent(id=str(uuid.uuid4()), memory_id=m.id, previous_status=previous,
                            resulting_status=m.status, validation_outcome=outcome, reason=reason)
    db.add(event)
    db.commit()
    try:
        hindsight.retain_validation_outcome(f"EXPIRY validation category={m.category} outcome={outcome} previous_interval={m.revalidation_interval_days} reason={reason}")
        m.sync_status = "synced"
    except Exception:
        m.sync_status = "failed"
    db.commit()
    return {"memory": memory_dict(m), "validation": {"previous_status": previous, "resulting_status": m.status}}


@router.post("/{memory_id}/sync")
def sync_memory(memory_id: str, db: Session = Depends(get_db)):
    m = db.get(Memory, memory_id)
    if not m:
        raise HTTPException(404, "Memory not found")
    try:
        hindsight.retain_memory(f"EXPIRY memory {m.title}: {m.content}",
                                document_id=m.id, metadata={"expiry_memory_id": m.id})
        m.sync_status = "synced"
        db.commit()
        return {"sync_status": m.sync_status}
    except Exception as exc:
        m.sync_status = "failed"
        db.commit()
        raise HTTPException(502, f"Hindsight sync failed: {type(exc).__name__}")


@router.post("/recall")
def recall(request: RecallRequest, db: Session = Depends(get_db)):
    try:
        recalled = hindsight.recall_relevant_memories(request.query, request.limit)
    except Exception as exc:
        raise HTTPException(502, f"Hindsight recall failed: {type(exc).__name__}")
    trusted, excluded, unmatched = [], [], []
    for item in recalled:
        text = getattr(item, "text", str(item))
        document_id = getattr(item, "document_id", None)
        metadata = getattr(item, "metadata", None) or {}
        stable_id = metadata.get("expiry_memory_id") if isinstance(metadata, dict) else None
        match = db.get(Memory, stable_id or document_id) if (stable_id or document_id) else None
        if not match:
            candidates = db.scalars(select(Memory).where(Memory.content.ilike(f"%{text[:40]}%"))).all()
            match = candidates[0] if candidates else None
        if not match:
            unmatched.append({"text": text, "reason": "No conservative PostgreSQL reference match"})
            continue
        expiry = calculate_expiry(match)
        if expiry["status"] in ("valid", "at_risk") and match.status not in ("superseded", "expired"):
            if match.superseded_by:
                replacement = db.get(Memory, match.superseded_by)
                if replacement:
                    trusted.append({
                        "text": replacement.content,
                        "memory_id": replacement.id,
                        "title": replacement.title,
                        "category": replacement.category,
                        "source": replacement.source,
                        "source_reliability": replacement.source_reliability,
                        "status": "valid",
                        "validity_score": replacement.validity_score,
                        "preferred_replacement": True,
                        "source_memory_id": match.id,
                    })
                    continue
            trusted.append({
                "text": text,
                "memory_id": match.id,
                "title": match.title,
                "content": match.content,
                "category": match.category,
                "source": match.source,
                "source_reliability": match.source_reliability,
                "last_verified_at": match.last_verified_at.isoformat() if match.last_verified_at else None,
                "status": expiry["status"],
                "validity_score": expiry["validity_score"],
            })
        else:
            effective_status = expiry["status"] if expiry["status"] in ("superseded", "expired", "unverified") else (match.status or expiry["status"])
            if match.status and match.status != effective_status:
                reason = f"Computed expiry status is {effective_status} (stored status was {match.status})"
            else:
                reason = f"Authoritative status is {effective_status}"
            excluded.append({
                "text": text,
                "memory_id": match.id,
                "title": match.title,
                "category": match.category,
                "status": effective_status,
                "stored_status": match.status,
                "calculated_status": expiry["status"],
                "superseded_by": match.superseded_by,
                "reason": reason,
            })
    if not trusted:
        return {"status": "insufficient_trusted_knowledge", "trusted_memories": [], "excluded_memories": excluded,
                "unmatched_memories": unmatched}
    return {"trusted_memories": trusted, "excluded_memories": excluded, "unmatched_memories": unmatched}
