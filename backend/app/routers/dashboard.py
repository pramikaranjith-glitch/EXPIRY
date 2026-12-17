from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from ..database import get_db
from ..models import Memory, ValidationEvent, Evidence, Decision, LearningProfile, Dependency

router = APIRouter(tags=["dashboard"])


@router.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db)):
    memories = db.scalars(select(Memory)).all()
    status_counts = {}
    for m in memories:
        status_counts[m.status] = status_counts.get(m.status, 0) + 1
    recent = db.scalars(select(ValidationEvent).order_by(ValidationEvent.timestamp.desc()).limit(10)).all()
    category_counts = {}
    for m in memories:
        category_counts[m.category] = category_counts.get(m.category, 0) + 1
    upcoming = sorted(
        [m for m in memories if m.next_verification_at and m.status not in ("superseded", "expired")],
        key=lambda m: m.next_verification_at,
    )
    return {
        "memory_count": len(memories),
        "status_distribution": status_counts,
        "category_distribution": category_counts,
        "decision_count": db.scalar(select(func.count()).select_from(Decision)),
        "dependency_count": db.scalar(select(func.count()).select_from(Dependency)),
        "evidence_count": db.scalar(select(func.count()).select_from(Evidence)),
        "recent_activity": [{c.name: getattr(e, c.name) for c in e.__table__.columns} for e in recent],
        "learning_profiles": db.scalar(select(func.count()).select_from(LearningProfile)),
        "upcoming_verifications": [
            {
                "id": m.id,
                "title": m.title,
                "category": m.category,
                "status": m.status,
                "revalidation_interval_days": m.revalidation_interval_days,
                "next_verification": m.next_verification_at,
            }
            for m in upcoming
        ],
    }
