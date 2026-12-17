from ..models import Evidence, Memory


def assess_evidence(memory: Memory, evidence: Evidence) -> tuple[str, str]:
    if evidence.reliability < 70:
        return "insufficient", "Evidence source reliability is below the confirmation threshold."
    if memory.subject and evidence.content:
        subject = memory.subject.lower()
        content = evidence.content.lower()
        if subject not in content:
            return "unrelated", "Evidence does not mention the memory subject."
    if memory.predicate and memory.value:
        predicate = memory.predicate.lower()
        value = memory.value.lower()
        content = evidence.content.lower()
        if predicate in content and value not in content:
            return "confirmed", f"Evidence discusses {predicate} but states a replacement value."
        if predicate in content and value in content:
            return "supporting", "Evidence contains the remembered predicate and value."
    return "possible", "Potential semantic conflict requires human review."
