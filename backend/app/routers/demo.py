import uuid
from datetime import timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import select
from ..database import get_db
from ..models import Memory, Decision, Dependency, utcnow
from ..services.hindsight_service import hindsight

router = APIRouter(prefix="/api/demo", tags=["demo"])


def _ensure_dependency(
    db: Session,
    source_memory_id: str,
    target_id: str,
    relationship_type: str = "depends_on",
    impact_severity: str = "high",
    description: str = "Fictional demo dependency",
) -> bool:
    existing = db.scalars(
        select(Dependency).where(
            Dependency.source_memory_id == source_memory_id,
            Dependency.dependent_memory_or_decision_id == target_id,
        ).limit(1)
    ).first()
    if existing:
        return False
    db.add(
        Dependency(
            id=str(uuid.uuid4()),
            source_memory_id=source_memory_id,
            dependent_memory_or_decision_id=target_id,
            relationship_type=relationship_type,
            impact_severity=impact_severity,
            description=description,
        )
    )
    return True


def ensure_demo_dependencies(db: Session) -> int:
    """Idempotently ensure demo memories and decisions have real dependency edges."""
    created = 0
    memories = db.scalars(select(Memory)).all()
    decisions = db.scalars(select(Decision)).all()

    by_decision_title = {d.title: d for d in decisions}
    api_memories = [m for m in memories if "Payment API v2 supported" in m.title]
    sdk_memories = [m for m in memories if "Payment SDK checkout dependency" in m.title]
    scholarship_memories = [m for m in memories if "Scholarship deadline" in m.title]
    store_memories = [m for m in memories if "Store opening hours" in m.title]

    # Ensure indirect memory->memory->decision node exists if API memory exists
    api_mem = next((m for m in api_memories if m.status not in ("superseded", "expired")), api_memories[0] if api_memories else None)
    sdk_mem = sdk_memories[0] if sdk_memories else None
    if api_mem and not sdk_mem:
        now = utcnow()
        sdk_mem = Memory(
            id=str(uuid.uuid4()),
            title="FICTIONAL DEMO: Payment SDK checkout dependency",
            content="Fictional scenario: Web checkout SDK pins Payment API v2 transport schema.",
            category="software apis",
            subject="Payment SDK",
            predicate="api transport",
            value="v2",
            source="fictional demo",
            source_reliability=82,
            last_verified_at=now,
            next_verification_at=now + timedelta(days=30),
            revalidation_interval_days=30,
            status="valid",
            validity_score=88,
            sync_status="pending",
        )
        db.add(sdk_mem)
        db.flush()
        sdk_memories = [sdk_mem]

    if api_mem:
        for title, sev in [
            ("Billing service", "high"),
            ("Subscription renewal", "medium"),
            ("Mobile payment module", "high"),
        ]:
            dec = by_decision_title.get(title)
            if dec and _ensure_dependency(db, api_mem.id, dec.id, "depends_on", sev, "Fictional payment API dependency"):
                created += 1

        if sdk_mem:
            if _ensure_dependency(db, api_mem.id, sdk_mem.id, "propagates_to", "high", "Checkout SDK relies on Payment API contract"):
                created += 1
            checkout_dec = by_decision_title.get("Checkout integration")
            if checkout_dec and _ensure_dependency(db, sdk_mem.id, checkout_dec.id, "depends_on", "high", "Checkout integration uses Payment SDK config"):
                created += 1
        else:
            checkout_dec = by_decision_title.get("Checkout integration")
            if checkout_dec and _ensure_dependency(db, api_mem.id, checkout_dec.id, "depends_on", "high", "Fictional payment API dependency"):
                created += 1

    if scholarship_memories and "Fictional scholarship application plan" in by_decision_title:
        if _ensure_dependency(
            db,
            scholarship_memories[0].id,
            by_decision_title["Fictional scholarship application plan"].id,
            "depends_on",
            "high",
            "Application timeline depends on scholarship deadline",
        ):
            created += 1

    if store_memories and "Fictional shopping plan" in by_decision_title:
        if _ensure_dependency(
            db,
            store_memories[0].id,
            by_decision_title["Fictional shopping plan"].id,
            "depends_on",
            "medium",
            "Shopping plan relies on store hours",
        ):
            created += 1

    return created


def _sync_memories_to_hindsight(memories: list[Memory]) -> None:
    for m in memories:
        if m.sync_status == "synced":
            continue
        try:
            hindsight.retain_memory(
                f"EXPIRY memory {m.title}: {m.content}",
                document_id=m.id,
                metadata={"expiry_memory_id": m.id, "category": m.category},
            )
            m.sync_status = "synced"
        except Exception:
            m.sync_status = "failed"


@router.post("/backfill")
def backfill(db: Session = Depends(get_db)):
    created = ensure_demo_dependencies(db)
    memories = db.scalars(select(Memory)).all()
    for m in memories:
        if not m.next_verification_at and m.status not in ("superseded", "expired"):
            ref = m.last_verified_at or m.created_at or utcnow()
            m.next_verification_at = ref + timedelta(days=m.revalidation_interval_days or 30)
    _sync_memories_to_hindsight([m for m in memories if m.title.startswith("FICTIONAL DEMO:")])
    db.commit()
    return {"backfilled_dependencies": created}


@router.post("/payment-v2-scenario")
def ensure_payment_v2_scenario(db: Session = Depends(get_db)):
    """Idempotently ensure an active (non-superseded) Payment API v2 scenario with real downstream dependencies exists."""
    existing_active = db.scalars(
        select(Memory).where(
            Memory.subject == "Payment API",
            Memory.value == "v2",
            Memory.status == "valid",
        ).limit(1)
    ).first()
    if existing_active:
        backfilled = ensure_demo_dependencies(db)
        # Ensure this active v2 memory has its downstream links
        decisions = {d.title: d for d in db.scalars(select(Decision)).all()}
        sdk_mem = db.scalars(
            select(Memory).where(Memory.title.like("FICTIONAL DEMO: Payment SDK checkout dependency%")).limit(1)
        ).first()
        for title, sev in [
            ("Billing service", "high"),
            ("Subscription renewal", "medium"),
            ("Mobile payment module", "high"),
        ]:
            dec = decisions.get(title)
            if dec and _ensure_dependency(db, existing_active.id, dec.id, "depends_on", sev, "Fictional payment API dependency"):
                backfilled += 1
        if sdk_mem and _ensure_dependency(db, existing_active.id, sdk_mem.id, "propagates_to", "high", "Checkout SDK relies on Payment API contract"):
            backfilled += 1
        db.commit()
        return {"created": False, "memory_id": existing_active.id, "title": existing_active.title, "dependencies_linked": backfilled}

    now = utcnow()
    all_api = db.scalars(select(Memory).where(Memory.subject == "Payment API")).all()
    cycle = len(all_api) + 1
    api_mem = Memory(
        id=str(uuid.uuid4()),
        title=f"FICTIONAL DEMO: Payment API v2 supported (scenario {cycle})",
        content="Fictional scenario: Payment API v2 is officially supported for checkout and billing integrations.",
        category="software apis",
        subject="Payment API",
        predicate="supported version",
        value="v2",
        source="fictional demo",
        source_reliability=85,
        last_verified_at=now,
        next_verification_at=now + timedelta(days=30),
        revalidation_interval_days=30,
        status="valid",
        validity_score=90,
        sync_status="pending",
    )
    db.add(api_mem)
    db.flush()

    decisions = {d.title: d for d in db.scalars(select(Decision)).all()}
    for d_title in ["Checkout integration", "Billing service", "Subscription renewal", "Mobile payment module"]:
        if d_title not in decisions:
            d = Decision(id=str(uuid.uuid4()), title=d_title, description="Fictional simulated decision")
            db.add(d)
            decisions[d_title] = d
    db.flush()

    sdk_mem = db.scalars(
        select(Memory).where(Memory.title.like("FICTIONAL DEMO: Payment SDK checkout dependency%")).limit(1)
    ).first()
    if not sdk_mem:
        sdk_mem = Memory(
            id=str(uuid.uuid4()),
            title="FICTIONAL DEMO: Payment SDK checkout dependency",
            content="Fictional scenario: Web checkout SDK pins Payment API v2 transport schema.",
            category="software apis",
            subject="Payment SDK",
            predicate="api transport",
            value="v2",
            source="fictional demo",
            source_reliability=82,
            last_verified_at=now,
            next_verification_at=now + timedelta(days=30),
            revalidation_interval_days=30,
            status="valid",
            validity_score=88,
            sync_status="pending",
        )
        db.add(sdk_mem)
        db.flush()

    linked = 0
    for title, sev in [
        ("Billing service", "high"),
        ("Subscription renewal", "medium"),
        ("Mobile payment module", "high"),
    ]:
        if _ensure_dependency(db, api_mem.id, decisions[title].id, "depends_on", sev, "Fictional payment API dependency"):
            linked += 1
    if _ensure_dependency(db, api_mem.id, sdk_mem.id, "propagates_to", "high", "Checkout SDK relies on Payment API contract"):
        linked += 1
    if _ensure_dependency(db, sdk_mem.id, decisions["Checkout integration"].id, "depends_on", "high", "Checkout integration uses Payment SDK config"):
        linked += 1

    _sync_memories_to_hindsight([api_mem, sdk_mem])
    db.commit()
    return {"created": True, "memory_id": api_mem.id, "title": api_mem.title, "dependencies_linked": linked}


@router.post("/seed")
def seed(db: Session = Depends(get_db)):
    existing = db.scalars(select(Memory).where(Memory.title.like("FICTIONAL DEMO:%Payment API v2 supported%"))).all()
    active_api = [m for m in existing if m.status not in ("superseded", "expired")]
    if active_api:
        backfilled = ensure_demo_dependencies(db)
        demo_memories = db.scalars(select(Memory).where(Memory.title.like("FICTIONAL DEMO:%"))).all()
        for m in demo_memories:
            if not m.next_verification_at and m.status not in ("superseded", "expired"):
                ref = m.last_verified_at or m.created_at or utcnow()
                m.next_verification_at = ref + timedelta(days=m.revalidation_interval_days or 30)
        _sync_memories_to_hindsight(demo_memories)
        db.commit()
        return {
            "seeded": False,
            "reason": "Initial payment API demo already exists",
            "memory_ids": [m.id for m in existing],
            "backfilled_dependencies": backfilled,
        }

    now = utcnow()
    cycle = len(existing)
    title = "FICTIONAL DEMO: Payment API v2 supported" + (f" (cycle {cycle})" if cycle else "")
    api = Memory(
        id=str(uuid.uuid4()),
        title=title,
        content="Fictional scenario: Payment API v2 is officially supported.",
        category="software apis",
        subject="Payment API",
        predicate="supported version",
        value="v2",
        source="fictional demo",
        source_reliability=85,
        last_verified_at=now,
        next_verification_at=now + timedelta(days=30),
        revalidation_interval_days=30,
        status="valid",
        validity_score=90,
        sync_status="pending",
    )
    sdk = Memory(
        id=str(uuid.uuid4()),
        title="FICTIONAL DEMO: Payment SDK checkout dependency" + (f" (cycle {cycle})" if cycle else ""),
        content="Fictional scenario: Web checkout SDK pins Payment API v2 transport schema.",
        category="software apis",
        subject="Payment SDK",
        predicate="api transport",
        value="v2",
        source="fictional demo",
        source_reliability=82,
        last_verified_at=now,
        next_verification_at=now + timedelta(days=30),
        revalidation_interval_days=30,
        status="valid",
        validity_score=88,
        sync_status="pending",
    )
    memories = [
        api,
        sdk,
        Memory(
            id=str(uuid.uuid4()),
            title="FICTIONAL DEMO: Scholarship deadline",
            content="Fictional scholarship application deadline is June 30.",
            category="education",
            subject="fictional scholarship",
            predicate="deadline",
            value="June 30",
            source="fictional demo",
            source_reliability=80,
            last_verified_at=now,
            next_verification_at=now + timedelta(days=45),
            revalidation_interval_days=45,
            status="valid",
            validity_score=86,
            sync_status="pending",
        ),
        Memory(
            id=str(uuid.uuid4()),
            title="FICTIONAL DEMO: Store opening hours",
            content="Fictional store opens at 9 AM.",
            category="personal",
            subject="fictional store",
            predicate="opening hours",
            value="9 AM",
            source="fictional demo",
            source_reliability=75,
            last_verified_at=now,
            next_verification_at=now + timedelta(days=90),
            revalidation_interval_days=90,
            status="valid",
            validity_score=84,
            sync_status="pending",
        ),
    ]
    db.add_all(memories)
    created_decisions = []
    decision_titles = [
        "Checkout integration",
        "Billing service",
        "Subscription renewal",
        "Mobile payment module",
        "Fictional scholarship application plan",
        "Fictional shopping plan",
    ]
    for d_title in decision_titles:
        existing_decision = db.scalars(select(Decision).where(Decision.title == d_title).limit(1)).first()
        if existing_decision:
            created_decisions.append(existing_decision)
        else:
            d = Decision(id=str(uuid.uuid4()), title=d_title, description="Fictional simulated decision")
            db.add(d)
            created_decisions.append(d)
    db.flush()
    deps_created = ensure_demo_dependencies(db)
    _sync_memories_to_hindsight(memories)
    db.commit()
    return {
        "seeded": True,
        "memory_ids": [m.id for m in memories],
        "dependencies_created": deps_created,
        "warning": "All records are explicitly fictional or simulated.",
    }
