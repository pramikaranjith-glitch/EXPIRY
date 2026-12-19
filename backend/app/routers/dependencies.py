import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Dependency, Memory, Decision
from ..schemas import DependencyCreate

router = APIRouter(prefix="/api/dependencies", tags=["dependencies"])


def dep_dict(d: Dependency):
    return {c.name: getattr(d, c.name) for c in d.__table__.columns}


@router.get("")
def list_dependencies(db: Session = Depends(get_db)):
    return {"items": [dep_dict(d) for d in db.scalars(select(Dependency)).all()]}


@router.post("")
def create_dependency(data: DependencyCreate, db: Session = Depends(get_db)):
    if not db.get(Memory, data.source_memory_id):
        raise HTTPException(404, "Source memory not found")
    target = db.get(Memory, data.dependent_memory_or_decision_id) or db.get(Decision, data.dependent_memory_or_decision_id)
    if not target:
        raise HTTPException(404, "Dependent memory or decision not found")
    d = Dependency(id=str(uuid.uuid4()), **data.model_dump())
    db.add(d)
    db.commit()
    return dep_dict(d)


@router.delete("/{dependency_id}")
def delete_dependency(dependency_id: str, db: Session = Depends(get_db)):
    d = db.get(Dependency, dependency_id)
    if not d:
        raise HTTPException(404, "Dependency not found")
    db.delete(d)
    db.commit()
    return {"deleted": dependency_id}


@router.get("/graph")
def dependency_graph(db: Session = Depends(get_db)):
    nodes, edges = [], []
    for m in db.scalars(select(Memory)).all():
        nodes.append({"id": m.id, "type": "memory", "label": m.title, "status": m.status})
    for dcn in db.scalars(select(Decision)).all():
        nodes.append({"id": dcn.id, "type": "decision", "label": dcn.title, "status": dcn.status})
    for dep in db.scalars(select(Dependency)).all():
        edges.append({"id": dep.id, "source": dep.source_memory_id, "target": dep.dependent_memory_or_decision_id,
                      "relationship": dep.relationship_type})
    return {"nodes": nodes, "edges": edges}


@router.get("/impact/{memory_id}")
def impact(memory_id: str, db: Session = Depends(get_db)):
    memory = db.get(Memory, memory_id)
    if not memory:
        raise HTTPException(404, "Memory not found")
    affected, paths, visited = [], [], set()

    def traverse(source, path):
        if source in visited:
            return
        visited.add(source)
        for dep in db.scalars(select(Dependency).where(Dependency.source_memory_id == source)).all():
            target = dep.dependent_memory_or_decision_id
            if target == memory_id:
                continue
            target_path = path + [target]
            affected.append(target)
            paths.append(target_path)
            traverse(target, target_path)

    traverse(memory_id, [memory_id])
    for target in affected:
        decision = db.get(Decision, target)
        if decision and memory.status in ("expired", "superseded"):
            decision.status = "at_risk"
    db.commit()
    return {"memory_id": memory_id, "affected": list(dict.fromkeys(affected)), "paths": paths, "cycles_protected": True}
