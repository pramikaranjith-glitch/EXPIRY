from datetime import datetime, timedelta, timezone
from ..models import Memory, utcnow

CATEGORY_INTERVALS = {
    "software apis": 30, "software_apis": 30, "policies": 90, "finance": 60,
    "healthcare": 30, "education": 45, "personal": 90, "general": 30,
}


def _aware(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def calculate_expiry(memory: Memory, as_of: datetime | None = None) -> dict:
    now = _aware(as_of or utcnow())
    reference = _aware(memory.last_verified_at or memory.created_at)
    age_days = max(0, (now - reference).total_seconds() / 86400)
    interval = memory.revalidation_interval_days or CATEGORY_INTERVALS.get(memory.category.lower(), 30)
    reliability = memory.source_reliability or 50
    codes = []

    if memory.status == "unverified" and not memory.last_verified_at:
        score = 35
        codes.append("UNVERIFIED")
    else:
        age_factor = max(0, 35 * (1 - age_days / max(interval * 2, 1)))
        reliability_factor = 25 * reliability / 100
        score = 40 + age_factor + reliability_factor

    if memory.status in ("superseded", "expired"):
        score = min(score, 20)
        codes.append("SUPERSEDED_OR_EXPIRED")
    if memory.expires_at:
        expires = _aware(memory.expires_at)
        if expires <= now:
            score = 0
            codes.append("EXPLICIT_EXPIRATION")

    score = max(0, min(100, round(score, 1)))
    if memory.status == "superseded" or (memory.expires_at and _aware(memory.expires_at) <= now):
        status = "expired" if memory.status != "superseded" else "superseded"
    elif memory.status == "unverified" and not memory.last_verified_at:
        status = "unverified"
    elif score >= 75:
        status = "valid"
    elif score >= 40:
        status = "at_risk"
    else:
        status = "expired"

    next_verification = now + timedelta(days=interval)
    return {
        "validity_score": score,
        "status": status,
        "breakdown": {"age_days": round(age_days, 1), "interval_days": interval, "source_reliability": reliability},
        "reason_codes": codes or ["WITHIN_REVALIDATION_WINDOW"],
        "explanation": f"Projected {status} based on age, category interval and source reliability.",
        "recommended_action": "Verify now" if status in ("expired", "at_risk", "unverified") else "No action currently required",
        "next_verification_date": next_verification.isoformat(),
    }
