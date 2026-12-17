from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Memory, Decision
from ..schemas import SimulationRequest
from ..services.expiry_engine import calculate_expiry

router = APIRouter(tags=["simulation"])


@router.post("/api/simulation")
def simulation(data: SimulationRequest, db: Session = Depends(get_db)):
    projected = []
    counts = {"valid": 0, "at_risk": 0, "expired": 0, "superseded": 0, "unverified": 0}
    for memory in db.scalars(select(Memory)).all():
        result = calculate_expiry(memory, data.future_date)
        counts[result["status"]] = counts.get(result["status"], 0) + 1
        projected.append({"memory_id": memory.id, "title": memory.title, "projected": result})
    decisions = db.scalars(select(Decision)).all()
    return {"projected": True, "database_mutated": False, "future_date": data.future_date,
            "counts": counts, "memories": projected,
            "affected_decisions": [{"id": d.id, "title": d.title, "status": d.status} for d in decisions]}
