from datetime import datetime
from typing import Optional
from pydantic import BaseModel, Field


class MemoryCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    content: str = Field(min_length=1)
    category: str = "general"
    subject: Optional[str] = None
    predicate: Optional[str] = None
    value: Optional[str] = None
    source: Optional[str] = None
    source_reliability: float = Field(default=50, ge=0, le=100)
    expires_at: Optional[datetime] = None
    revalidation_interval_days: int = Field(default=30, ge=1, le=3650)
    verified: bool = False


class MemoryPatch(BaseModel):
    title: Optional[str] = None
    content: Optional[str] = None
    category: Optional[str] = None
    subject: Optional[str] = None
    predicate: Optional[str] = None
    value: Optional[str] = None
    source: Optional[str] = None
    source_reliability: Optional[float] = Field(default=None, ge=0, le=100)
    expires_at: Optional[datetime] = None
    revalidation_interval_days: Optional[int] = Field(default=None, ge=1, le=3650)
    status: Optional[str] = None


class EvidenceCreate(BaseModel):
    memory_id: str
    content: str = Field(min_length=1)
    source: Optional[str] = None
    reliability: float = Field(default=50, ge=0, le=100)
    observation_at: Optional[datetime] = None
    effective_at: Optional[datetime] = None
    evidence_type: str = "observation"
    replacement_value: Optional[str] = None
    replacement_content: Optional[str] = None


class DecisionCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    description: Optional[str] = None


class DependencyCreate(BaseModel):
    source_memory_id: str
    dependent_memory_or_decision_id: str
    relationship_type: str = "depends_on"
    impact_severity: str = "medium"
    description: Optional[str] = None


class RecallRequest(BaseModel):
    query: str = Field(min_length=1)
    limit: int = Field(default=20, ge=1, le=100)


class SimulationRequest(BaseModel):
    future_date: datetime


class LearningRecalculate(BaseModel):
    category: str


class CollaborationRunRequest(BaseModel):
    memory_id: str
    evidence_id: Optional[str] = None
    evidence_content: Optional[str] = None
    force: bool = False
    wait: bool = False


class TomValidationReport(BaseModel):
    task_id: Optional[str] = None
    verdict: str = "needs_review"
    confidence: float = Field(default=50.0, ge=0, le=100)
    contradicts_current_claim: bool = False
    recommended_action: str = "Review claim manually"
    rationale: str = ""
    raw_excerpt: Optional[str] = None
    schema_validated: bool = True


class JerryImpactReport(BaseModel):
    task_id: Optional[str] = None
    severity: str = "medium"
    affected_memory_ids: list[str] = Field(default_factory=list)
    affected_decision_ids: list[str] = Field(default_factory=list)
    invalid_or_unrecognized_ids: list[str] = Field(default_factory=list)
    impact_summary: str = ""
    recommended_mitigations: list[str] = Field(default_factory=list)
    raw_excerpt: Optional[str] = None
    schema_validated: bool = True
