from datetime import datetime, timedelta, timezone
from app.models import Memory
from app.services.expiry_engine import calculate_expiry
from app.services.contradiction_engine import assess_evidence


def memory(**kwargs):
    values = dict(id="m1", title="test", content="test", category="general",
                  source_reliability=80, revalidation_interval_days=30,
                  created_at=datetime.now(timezone.utc), status="valid",
                  validity_score=80, confidence_score=80)
    values.update(kwargs)
    return Memory(**values)


def test_fresh_memory_valid():
    m = memory(last_verified_at=datetime.now(timezone.utc))
    result = calculate_expiry(m)
    assert result["status"] in ("valid", "at_risk")


def test_aging_memory_risk():
    m = memory(last_verified_at=datetime.now(timezone.utc) - timedelta(days=100))
    assert calculate_expiry(m)["status"] in ("at_risk", "expired")


def test_explicit_expiration_overrides_score():
    m = memory(last_verified_at=datetime.now(timezone.utc),
               expires_at=datetime.now(timezone.utc) - timedelta(days=1))
    result = calculate_expiry(m)
    assert result["status"] == "expired"
    assert "EXPLICIT_EXPIRATION" in result["reason_codes"]


def test_untrusted_evidence_is_not_confirmed():
    m = memory(subject="API", predicate="version", value="v2")
    evidence = type("Evidence", (), {"reliability": 40, "content": "API version v3"})()
    assessment, _ = assess_evidence(m, evidence)
    assert assessment == "insufficient"


def test_confirmed_structured_contradiction():
    m = memory(subject="API", predicate="version", value="v2")
    evidence = type("Evidence", (), {"reliability": 90, "content": "API version v3"})()
    assessment, _ = assess_evidence(m, evidence)
    assert assessment == "confirmed"
