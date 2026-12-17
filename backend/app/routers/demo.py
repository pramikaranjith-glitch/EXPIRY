import uuid
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Memory, Decision, Dependency, utcnow
from ..services.hindsight_service import hindsight

router = APIRouter(prefix="/api/demo", tags=["demo"])


@router.post("/seed")
def seed(db: Session = Depends(get_db)):
    existing = db.scalars(select(Memory).where(Memory.title.like("FICTIONAL DEMO:%Payment API v2 supported%"))).all()
    active_api = [m for m in existing if m.status not in ("superseded", "expired")]
    if active_api:
        return {"seeded": False, "reason": "Initial payment API demo already exists",
                "memory_ids": [m.id for m in existing]}
    cycle = len(existing)
    title = "FICTIONAL DEMO: Payment API v2 supported" + (f" (cycle {cycle})" if cycle else "")
    api = Memory(id=str(uuid.uuid4()), title=title,
                 content="Fictional scenario: Payment API v2 is officially supported.", category="software apis",
                 subject="Payment API", predicate="supported version", value="v2", source="fictional demo",
                 source_reliability=85, last_verified_at=utcnow(), revalidation_interval_days=30,
                 status="valid", validity_score=90, sync_status="pending")
    memories = [
        api,
        Memory(id=str(uuid.uuid4()), title="FICTIONAL DEMO: Scholarship deadline",
              content="Fictional scholarship application deadline is June 30.", category="education",
              subject="fictional scholarship", predicate="deadline", value="June 30",
              source="fictional demo", source_reliability=80, last_verified_at=utcnow(),
              revalidation_interval_days=45, status="valid", sync_status="pending"),
        Memory(id=str(uuid.uuid4()), title="FICTIONAL DEMO: Store opening hours",
              content="Fictional store opens at 9 AM.", category="personal", subject="fictional store",
              predicate="opening hours", value="9 AM", source="fictional demo", source_reliability=75,
              last_verified_at=utcnow(), revalidation_interval_days=90, status="valid", sync_status="pending"),
    ]
    db.add_all(memories)
    created_decisions = []
    decision_titles = ["Checkout integration", "Billing service", "Subscription renewal", "Mobile payment module",
                       "Fictional scholarship application plan", "Fictional shopping plan"]
    for title in decision_titles:
        existing_decision = db.scalars(select(Decision).where(Decision.title == title).limit(1)).first()
        if existing_decision:
            created_decisions.append(existing_decision)
        else:
            d = Decision(id=str(uuid.uuid4()), title=title, description="Fictional simulated decision")
            db.add(d)
            created_decisions.append(d)
    db.flush()
    for d in created_decisions[:4]:
        db.add(Dependency(id=str(uuid.uuid4()), source_memory_id=api.id,
                          dependent_memory_or_decision_id=d.id, relationship_type="depends_on",
                          impact_severity="high", description="Fictional demo dependency"))
    db.commit()
    try:
        hindsight.retain_memory("FICTIONAL DEMO seed: Payment API v2 supported")
    except Exception:
        pass
    return {"seeded": True, "memory_ids": [m.id for m in memories],
            "warning": "All records are explicitly fictional or simulated."}
