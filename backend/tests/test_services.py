from app.services.hindsight_service import HindsightService


def test_hindsight_unconfigured_failure_is_handled(monkeypatch):
    service = HindsightService()
    monkeypatch.setattr("app.services.hindsight_service.HINDSIGHT_BASE_URL", "")
    try:
        service.recall_relevant_memories("test")
        assert False, "Expected configuration failure"
    except RuntimeError:
        assert True
