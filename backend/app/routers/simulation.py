from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Memory, Decision, Dependency
from ..schemas import SimulationRequest
from ..services.expiry_engine import calculate_expiry

router = APIRouter(tags=["simulation"])


@router.post("/api/simulation")
def simulation(data: SimulationRequest, db: Session = Depends(get_db)):
    projected = []
    projected_by_id = {}
    counts = {"valid": 0, "at_risk": 0, "expired": 0, "superseded": 0, "unverified": 0}
    for memory in db.scalars(select(Memory)).all():
        result = calculate_expiry(memory, data.future_date)
        counts[result["status"]] = counts.get(result["status"], 0) + 1
        projected_by_id[memory.id] = (memory, result)
        projected.append({"memory_id": memory.id, "title": memory.title, "category": memory.category, "projected": result})

    deps = db.scalars(select(Dependency)).all()
    upstream_map: dict[str, list[str]] = {}
    for dep in deps:
        upstream_map.setdefault(dep.dependent_memory_or_decision_id, []).append(dep.source_memory_id)

    def collect_upstream_risks(target_id: str) -> list[str]:
        risks, visited, stack = [], set(), list(upstream_map.get(target_id, []))
        while stack:
            src = stack.pop()
            if src in visited:
                continue
            visited.add(src)
            if src in projected_by_id:
                mem, res = projected_by_id[src]
                if res["status"] in ("expired", "superseded", "at_risk"):
                    risks.append(mem.title)
            stack.extend(upstream_map.get(src, []))
        return risks

    decisions = db.scalars(select(Decision)).all()
    affected_decisions = []
    for d in decisions:
        risk_sources = collect_upstream_risks(d.id)
        projected_status = "at_risk" if (d.status == "at_risk" or risk_sources) else d.status
        affected_decisions.append({
            "id": d.id,
            "title": d.title,
            "status": projected_status,
            "current_status": d.status,
            "impacted_by": risk_sources,
        })

    return {"projected": True, "database_mutated": False, "future_date": data.future_date,
            "counts": counts, "memories": projected,
            "affected_decisions": affected_decisions}
