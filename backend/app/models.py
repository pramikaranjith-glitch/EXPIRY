from datetime import datetime, timezone
from sqlalchemy import String, Text, Float, Integer, DateTime, ForeignKey, UniqueConstraint, Index
from sqlalchemy.orm import Mapped, mapped_column
from .database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Memory(Base):
    __tablename__ = "memories"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(255))
    content: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(String(64), default="general")
    subject: Mapped[str | None] = mapped_column(String(255), nullable=True)
    predicate: Mapped[str | None] = mapped_column(String(255), nullable=True)
    value: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str | None] = mapped_column(String(255), nullable=True)
    source_reliability: Mapped[float] = mapped_column(Float, default=50)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    next_verification_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    validity_score: Mapped[float] = mapped_column(Float, default=50)
    confidence_score: Mapped[float] = mapped_column(Float, default=50)
    revalidation_interval_days: Mapped[int] = mapped_column(Integer, default=30)
    status: Mapped[str] = mapped_column(String(32), default="unverified")
    hindsight_reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    superseded_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    sync_status: Mapped[str] = mapped_column(String(32), default="pending")


class Evidence(Base):
    __tablename__ = "evidence"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    memory_id: Mapped[str] = mapped_column(String(36), ForeignKey("memories.id", ondelete="CASCADE"))
    content: Mapped[str] = mapped_column(Text)
    source: Mapped[str | None] = mapped_column(String(255), nullable=True)
    reliability: Mapped[float] = mapped_column(Float, default=50)
    observation_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    effective_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    evidence_type: Mapped[str] = mapped_column(String(32), default="observation")
    contradiction_assessment: Mapped[str] = mapped_column(String(32), default="insufficient")
    assessment_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    verification_status: Mapped[str] = mapped_column(String(32), default="pending")


class Decision(Base):
    __tablename__ = "decisions"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    title: Mapped[str] = mapped_column(String(255))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    risk_score: Mapped[float] = mapped_column(Float, default=0)
    status: Mapped[str] = mapped_column(String(32), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Dependency(Base):
    __tablename__ = "dependencies"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    source_memory_id: Mapped[str] = mapped_column(String(36), ForeignKey("memories.id", ondelete="CASCADE"))
    dependent_memory_or_decision_id: Mapped[str] = mapped_column(String(36))
    relationship_type: Mapped[str] = mapped_column(String(64), default="depends_on")
    impact_severity: Mapped[str] = mapped_column(String(32), default="medium")
    description: Mapped[str | None] = mapped_column(Text, nullable=True)


class ValidationEvent(Base):
    __tablename__ = "validation_events"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    memory_id: Mapped[str] = mapped_column(String(36), ForeignKey("memories.id", ondelete="CASCADE"))
    previous_status: Mapped[str | None] = mapped_column(String(32), nullable=True)
    resulting_status: Mapped[str] = mapped_column(String(32))
    validation_outcome: Mapped[str] = mapped_column(String(32))
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class LearningProfile(Base):
    __tablename__ = "learning_profiles"
    category: Mapped[str] = mapped_column(String(64), primary_key=True)
    successful_validations: Mapped[int] = mapped_column(Integer, default=0)
    failed_validations: Mapped[int] = mapped_column(Integer, default=0)
    contradiction_frequency: Mapped[float] = mapped_column(Float, default=0)
    current_recommended_interval: Mapped[int] = mapped_column(Integer, default=30)
    previous_interval: Mapped[int] = mapped_column(Integer, default=30)
    learning_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)
    last_updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AgentCollaboration(Base):
    __tablename__ = "agent_collaborations"
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    memory_id: Mapped[str] = mapped_column(String(36), ForeignKey("memories.id", ondelete="CASCADE"))
    evidence_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    request_fingerprint: Mapped[str] = mapped_column(String(64))
    band_room_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    band_room_url: Mapped[str | None] = mapped_column(String(512), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="pending")
    tom_handle: Mapped[str] = mapped_column(String(128), default="@pramikaranjith/tom")
    jerry_handle: Mapped[str] = mapped_column(String(128), default="@pramikaranjith/jerry")
    outbound_message_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    tom_message_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    jerry_message_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    tom_report_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    jerry_report_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    timeline_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    hindsight_sync_status: Mapped[str] = mapped_column(String(32), default="not_attempted")
    error_detail: Mapped[str | None] = mapped_column(Text, nullable=True)
    duration_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


Index("ix_memories_status", Memory.status)
Index("ix_memories_category", Memory.category)
Index("ix_evidence_memory", Evidence.memory_id)
Index("ix_dependency_source", Dependency.source_memory_id)
Index("ix_collaboration_memory", AgentCollaboration.memory_id)
Index("ix_collaboration_status", AgentCollaboration.status)
UniqueConstraint(ValidationEvent.memory_id, ValidationEvent.timestamp, name="uq_validation_event_moment")
