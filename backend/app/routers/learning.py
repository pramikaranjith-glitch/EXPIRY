from datetime import timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import LearningProfile, ValidationEvent, Memory, utcnow
from ..schemas import LearningRecalculate
from ..services.hindsight_service import hindsight

router = APIRouter(prefix="/api/learning", tags=["learning"])


@router.get("/profiles")
def profiles(db: Session = Depends(get_db)):
    return {"items": [{c.name: getattr(p, c.name) for c in p.__table__.columns} for p in db.scalars(select(LearningProfile)).all()]}


@router.get("/history")
def history(db: Session = Depends(get_db)):
    return {"items": [{c.name: getattr(e, c.name) for c in e.__table__.columns} for e in db.scalars(select(ValidationEvent).order_by(ValidationEvent.timestamp.desc())).all()]}


@router.post("/recalculate")
def recalculate(data: LearningRecalculate, db: Session = Depends(get_db)):
    category_key = data.category.lower()
    profile = db.get(LearningProfile, category_key)
    if not profile:
        profile = LearningProfile(category=category_key, current_recommended_interval=30, previous_interval=30)
        db.add(profile)
    old = profile.current_recommended_interval
    try:
        experiences = hindsight.recall_past_validation_experiences(
            f"{data.category} validation outcomes outdated before scheduled failure contradiction replacement success")
        excerpts = [getattr(x, "text", str(x)) for x in experiences[:5]]
        hindsight_status = "succeeded"
    except Exception as exc:
        experiences, excerpts = [], []
        hindsight_status = f"failed:{type(exc).__name__}"
    events = db.scalars(select(ValidationEvent).join(Memory, ValidationEvent.memory_id == Memory.id).where(
        Memory.category == category_key)).all()
    failures = sum(1 for e in events if e.validation_outcome != "success")
    successes = sum(1 for e in events if e.validation_outcome == "success")
    combined = " ".join(excerpts).lower()
    recalled_failure = any(
        word in combined for word in ("outdated", "failed", "failure", "contradiction", "superseded", "discontinued")
    )
    recalled_success = "success" in combined
    if hindsight_status == "succeeded" and recalled_failure:
        new = max(7, int(old * 0.75))
        rationale = "Actual Hindsight recall contained failure/outdated experience excerpts; interval reduced."
    elif hindsight_status == "succeeded" and recalled_success and failures <= successes:
        new = min(365, int(old * 1.10))
        rationale = "Actual Hindsight recall contained success experiences; interval gradually increased."
    else:
        new = old
        rationale = ("Hindsight recall failed or returned no actionable relevant experiences; "
                     "interval unchanged." if hindsight_status != "succeeded"
                     else "Hindsight recall returned no actionable relevant experiences; interval unchanged.")
    profile.previous_interval = old
    profile.current_recommended_interval = new
    profile.successful_validations = successes
    profile.failed_validations = failures
    profile.contradiction_frequency = round(failures / len(events), 3) if events else 0.0
    profile.learning_explanation = rationale
    profile.last_updated_at = utcnow()
    if new != old:
        active_memories = db.scalars(
            select(Memory).where(Memory.category == category_key, Memory.status.in_(("valid", "at_risk")))
        ).all()
        for mem in active_memories:
            mem.revalidation_interval_days = new
            ref = mem.last_verified_at or mem.created_at
            if ref:
                mem.next_verification_at = ref + timedelta(days=new)
    db.commit()
    return {"category": data.category, "previous_verification_interval": old, "new_verification_interval": new,
            "number_of_relevant_experiences_recalled": len(experiences),
            "hindsight_status": hindsight_status, "learning_rationale": rationale,
            "supporting_experience_excerpts": excerpts, "before_and_after": {"before": old, "after": new},
            "influenced_by_hindsight": new != old}
