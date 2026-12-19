"""Targeted regression tests for the 3 audit correctness fixes in EVALUATION.md."""
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import Base
from app.models import Decision, Dependency, Memory, utcnow
from app.routers import dependencies, evidence as evidence_router, memories as memories_router
from app.schemas import EvidenceCreate, RecallRequest


def _make_db():
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    return sessionmaker(bind=engine)()


def test_recall_exclusion_reason_uses_computed_expiry_status():
    """Stored 'valid' memory with expired timestamp must report 'expired', not 'valid', in reason."""
    db = _make_db()
    now = utcnow()
    stale_expired = Memory(
        id="mem-expired-stale-status",
        title="Legacy API v1",
        content="Legacy Payment API v1 notice",
        category="software apis",
        subject="Payment API",
        predicate="legacy version",
        value="v1",
        source="archive",
        source_reliability=80,
        created_at=now - timedelta(days=120),
        last_verified_at=now - timedelta(days=120),
        expires_at=now - timedelta(days=1),
        status="valid",  # stale stored status
        validity_score=80,
        sync_status="synced",
    )
    db.add(stale_expired)
    db.commit()

    candidates = [
        SimpleNamespace(
            text=stale_expired.content,
            document_id=stale_expired.id,
            metadata={"expiry_memory_id": stale_expired.id},
        )
    ]
    with patch.object(memories_router.hindsight, "recall_relevant_memories", return_value=candidates):
        res = memories_router.recall(RecallRequest(query="Payment API", limit=5), db)

    assert len(res["trusted_memories"]) == 0
    assert len(res["excluded_memories"]) == 1
    excl = res["excluded_memories"][0]
    assert excl["status"] == "expired"
    assert excl["stored_status"] == "valid"
    assert excl["calculated_status"] == "expired"
    assert "expired" in excl["reason"].lower()
    assert "stored status was valid" in excl["reason"].lower()


def test_dependency_impact_cycle_excludes_root_memory():
    """Cycles must terminate safely without listing the root memory as its own affected descendant."""
    db = _make_db()
    now = utcnow()
    m_api = Memory(
        id="mem-api", title="Payment API v2", content="API v2", category="software apis",
        subject="Payment API", predicate="supported version", value="v2",
        status="valid", last_verified_at=now,
    )
    m_sdk = Memory(
        id="mem-sdk", title="Payment SDK", content="SDK v2", category="software apis",
        subject="Payment SDK", predicate="api transport", value="v2",
        status="valid", last_verified_at=now,
    )
    d_checkout = Decision(id="dec-checkout", title="Checkout integration", description="Checkout")
    db.add_all([m_api, m_sdk, d_checkout])
    db.add_all([
        Dependency(id="dep-1", source_memory_id="mem-api", dependent_memory_or_decision_id="mem-sdk", relationship_type="propagates_to", impact_severity="high"),
        Dependency(id="dep-2", source_memory_id="mem-sdk", dependent_memory_or_decision_id="dec-checkout", relationship_type="depends_on", impact_severity="high"),
        Dependency(id="dep-cycle", source_memory_id="mem-sdk", dependent_memory_or_decision_id="mem-api", relationship_type="cyclic_ref", impact_severity="low"),
    ])
    db.commit()

    imp = dependencies.impact("mem-api", db)
    assert imp["cycles_protected"] is True
    assert "mem-api" not in imp["affected"]
    assert "mem-sdk" in imp["affected"]
    assert "dec-checkout" in imp["affected"]
    assert len(imp["affected"]) == 2


def test_evidence_separates_affected_decisions_and_memories():
    """affected_decisions must contain only Decision IDs; intermediate memories go in affected_memories."""
    db = _make_db()
    now = utcnow()
    m_api = Memory(
        id="mem-api-ev", title="Payment API v2", content="Payment API v2 supported", category="software apis",
        subject="Payment API", predicate="supported version", value="v2",
        status="valid", last_verified_at=now,
    )
    m_sdk = Memory(
        id="mem-sdk-ev", title="Payment SDK", content="Payment SDK v2", category="software apis",
        subject="Payment SDK", predicate="api transport", value="v2",
        status="valid", last_verified_at=now,
    )
    d_billing = Decision(id="dec-billing", title="Billing service", description="Billing")
    d_checkout = Decision(id="dec-checkout-ev", title="Checkout integration", description="Checkout")
    db.add_all([m_api, m_sdk, d_billing, d_checkout])
    db.add_all([
        Dependency(id="d1", source_memory_id="mem-api-ev", dependent_memory_or_decision_id="dec-billing", relationship_type="depends_on", impact_severity="high"),
        Dependency(id="d2", source_memory_id="mem-api-ev", dependent_memory_or_decision_id="mem-sdk-ev", relationship_type="propagates_to", impact_severity="high"),
        Dependency(id="d3", source_memory_id="mem-sdk-ev", dependent_memory_or_decision_id="dec-checkout-ev", relationship_type="depends_on", impact_severity="high"),
    ])
    db.commit()

    with patch.object(evidence_router.hindsight, "retain_new_evidence", return_value={"ok": True}):
        res = evidence_router.create_evidence(
            EvidenceCreate(
                memory_id="mem-api-ev",
                content="Payment API v2 is discontinued; Payment API v3 is required.",
                source="Official API Changelog",
                reliability=90,
                evidence_type="deprecation",
                replacement_value="v3",
            ),
            db,
        )

    assert sorted(res["affected_decisions"]) == ["dec-billing", "dec-checkout-ev"]
    assert res["affected_memories"] == ["mem-sdk-ev"]
    assert "mem-sdk-ev" not in res["affected_decisions"]
    assert "mem-api-ev" not in res["affected_decisions"]
    assert "mem-api-ev" not in res["affected_memories"]
