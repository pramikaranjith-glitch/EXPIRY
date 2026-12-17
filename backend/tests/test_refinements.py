import uuid
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database import Base
from app.models import Memory, Decision, Dependency, LearningProfile
from app.schemas import EvidenceCreate, RecallRequest, LearningRecalculate, SimulationRequest
from app.routers.evidence import create_evidence
from app.routers.memories import recall
from app.routers.learning import recalculate
from app.routers import simulation
from app.services.hindsight_service import hindsight


def db():
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine)()


def memory(mid, **changes):
    values = dict(id=mid, title="API", content="API v2", category="software apis",
                  subject="Payment API", predicate="supported version", value="v2",
                  source_reliability=85, revalidation_interval_days=30,
                  created_at=datetime.now(timezone.utc), last_verified_at=datetime.now(timezone.utc),
                  status="valid", validity_score=90, confidence_score=85)
    values.update(changes)
    return Memory(**values)


def test_replacement_version_and_duplicate(monkeypatch):
    session = db()
    old = memory("old")
    session.add(old)
    session.commit()
    monkeypatch.setattr(hindsight, "retain_new_evidence", lambda *a, **k: None)
    data = EvidenceCreate(memory_id="old", content="Payment API v2 discontinued; Payment API v3 required",
                          source="fictional", reliability=90, replacement_value="v3")
    first = create_evidence(data, session)
    second = create_evidence(data, session)
    assert first["replacement_memory_id"]
    assert second["duplicate"] is True
    replacement = session.get(Memory, first["replacement_memory_id"])
    assert replacement.version == 2 and replacement.value == "v3"
    assert session.get(Memory, "old").superseded_by == replacement.id


def test_untrusted_evidence_does_not_supersede(monkeypatch):
    session = db()
    old = memory("old")
    session.add(old)
    session.commit()
    monkeypatch.setattr(hindsight, "retain_new_evidence", lambda *a, **k: None)
    result = create_evidence(EvidenceCreate(memory_id="old", content="Payment API v3 required",
                                            reliability=20, replacement_value="v3"), session)
    assert result["replacement_memory_id"] is None
    assert session.get(Memory, "old").status == "valid"


def test_recall_excludes_expired_superseded_and_unmatched(monkeypatch):
    session = db()
    expired = memory("expired", status="expired", content="expired fact")
    old = memory("old", status="superseded", content="old fact")
    session.add_all([expired, old])
    session.commit()
    monkeypatch.setattr(hindsight, "recall_relevant_memories",
                        lambda *a: [SimpleNamespace(text="expired fact", document_id="expired",
                                                    metadata={"expiry_memory_id": "expired"}),
                                    SimpleNamespace(text="unmatched external fact", document_id="none",
                                                    metadata=None)])
    result = recall(RecallRequest(query="fact"), session)
    assert result["status"] == "insufficient_trusted_knowledge"
    assert result["excluded_memories"][0]["memory_id"] == "expired"
    assert result["unmatched_memories"]


def test_dependency_direct_indirect_and_cycle():
    session = db()
    m1, m2 = memory("m1"), memory("m2")
    d = Decision(id="d", title="decision", status="active")
    session.add_all([m1, m2, d,
                     Dependency(id="x", source_memory_id="m1", dependent_memory_or_decision_id="m2"),
                     Dependency(id="y", source_memory_id="m2", dependent_memory_or_decision_id="d"),
                     Dependency(id="z", source_memory_id="m2", dependent_memory_or_decision_id="m1")])
    session.commit()
    from app.routers.dependencies import impact
    result = impact("m1", session)
    assert "m2" in result["affected"] and "d" in result["affected"] and result["cycles_protected"]


def test_hindsight_learning_influence_and_outage(monkeypatch):
    session = db()
    session.add(LearningProfile(category="software apis", current_recommended_interval=30,
                                previous_interval=30))
    session.commit()
    monkeypatch.setattr(hindsight, "recall_past_validation_experiences",
                        lambda *a: [SimpleNamespace(text="Previous API knowledge failed and became outdated")])
    result = recalculate(LearningRecalculate(category="software apis"), session)
    assert result["new_verification_interval"] < result["previous_verification_interval"]
    assert result["influenced_by_hindsight"] and result["supporting_experience_excerpts"]

    monkeypatch.setattr(hindsight, "recall_past_validation_experiences",
                        lambda *a: (_ for _ in ()).throw(RuntimeError("out")))
    result = recalculate(LearningRecalculate(category="software apis"), session)
    assert result["hindsight_status"].startswith("failed") and not result["influenced_by_hindsight"]


def test_simulation_read_only():
    session = db()
    m = memory("m", last_verified_at=datetime.now(timezone.utc) - timedelta(days=1))
    d = Decision(id="d1", title="Checkout decision", status="active")
    session.add_all([m, d, Dependency(id="dep1", source_memory_id="m", dependent_memory_or_decision_id="d1")])
    session.commit()
    before = session.get(Memory, "m").status
    result = simulation.simulation(SimulationRequest(future_date=datetime.now(timezone.utc) + timedelta(days=365)),
                                   session)
    assert result["database_mutated"] is False
    assert session.get(Memory, "m").status == before
    assert session.get(Decision, "d1").status == "active"
    assert result["affected_decisions"][0]["status"] == "at_risk"


def test_demo_seed_idempotent_dependency_backfill(monkeypatch):
    from app.routers.demo import seed, backfill
    session = db()
    monkeypatch.setattr(hindsight, "retain_memory", lambda *a, **k: None)
    # Simulate pre-existing demo records with zero dependencies (known bug)
    m_api = Memory(
        id="api-1",
        title="FICTIONAL DEMO: Payment API v2 supported",
        content="Fictional scenario: Payment API v2 is officially supported.",
        category="software apis",
        subject="Payment API",
        predicate="supported version",
        value="v2",
        status="valid",
        sync_status="pending",
    )
    d1 = Decision(id="dec-1", title="Checkout integration", status="active")
    d2 = Decision(id="dec-2", title="Billing service", status="active")
    session.add_all([m_api, d1, d2])
    session.commit()

    res1 = seed(session)
    assert res1["seeded"] is False
    assert res1["backfilled_dependencies"] >= 2
    assert session.query(Dependency).count() >= 2

    # Second call must be strictly idempotent
    count_after_first = session.query(Dependency).count()
    res2 = backfill(session)
    assert res2["backfilled_dependencies"] == 0
    assert session.query(Dependency).count() == count_after_first
