import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Decision
from ..schemas import DecisionCreate

router = APIRouter(prefix="/api/decisions", tags=["decisions"])


@router.get("")
def list_decisions(db: Session = Depends(get_db)):
    return {"items": [{c.name: getattr(d, c.name) for c in d.__table__.columns} for d in db.scalars(select(Decision)).all()]}


@router.post("")
def create_decision(data: DecisionCreate, db: Session = Depends(get_db)):
    d = Decision(id=str(uuid.uuid4()), title=data.title, description=data.description)
    db.add(d)
    db.commit()
    return {c.name: getattr(d, c.name) for c in d.__table__.columns}
