# EXPIRY: Independent Technical Evidence & Publication Audit

**Audit Type:** Technical Evaluation + Minimal Correctness Patch (3 targeted bug fixes + regression tests)
**Audit Date:** December 19, 2026
**Repository:** `/Users/pramikaranjith/EXPIRY/EXPIRY` (`v0.2.0`)
**Methodology:** Experiments 1–3 executed in an isolated `sqlite:///:memory:` database invoking the exact EXPIRY routers and service functions (`demo.seed`, `evidence.create_evidence`, `memories.recall`, `dependencies.impact`, `learning.recalculate`). Experiment 3 additionally includes a **live Hindsight Cloud retain/recall round-trip** on a temporary bank (`expiry-eval-temp-13db2be8`, deleted immediately after verification) without touching `backend/.env` or the production bank. Experiment 4 audited via read-only `GET` requests against persisted PostgreSQL records from live Band.ai executions.

---

## Executive Summary & Strongest Defensible Technical Contribution

**Strongest Defensible Contribution:**
EXPIRY implements a **dual-plane epistemic validity architecture** that separates **semantic recall** (Hindsight Cloud) from **authoritative temporal lifecycle state** (PostgreSQL + deterministic expiry/contradiction/dependency engines), and optionally layers **schema-validated, non-authoritative multi-agent triage** (Band.ai `Tom` and `Jerry`) on top.

What makes this defensible to a skeptical reviewer is **not** complex ML or novel LLM reasoning—it is the **concrete engineering guarantees** enforced around AI memory:
1. **Hard exclusion of stale and unanchored recall:** Even when semantic search returns superseded, explicitly expired, or unanchored text, `POST /api/memories/recall` refuses to promote it as trusted knowledge (Experiment 1: `0/2` stale claims leaked vs. `2/2` in unfiltered baseline).
2. **Audit-preserving supersession with cycle-safe multi-hop impact tracing:** Contradictory high-reliability evidence creates a versioned replacement (`v1 → v2`) while marking prior claims `superseded` (never deleting them) and propagating risk across multi-hop memory→memory→decision paths (Experiment 2: `4/4` expected decisions on Payment API, `1/1` Scholarship, `1/1` Store Hours, `0` missed, `0` false positives).
3. **Proven causal separation between Hindsight recall and deterministic DB state:** A controlled 5-variant ablation (Experiment 3) demonstrates that adaptive revalidation interval changes (`30d → 22d`) are triggered by Hindsight-recalled experience text—even when PostgreSQL has 0 failure rows—and gracefully fail closed (`30d → 30d`) on Hindsight outage or empty recall.
4. **Non-authoritative multi-agent advisory isolation:** Persisted live Band.ai task `0c62fb7a-d1d1-4b1e-a42e-a03643d790dd` (`39.4s`) validated all 4 decision UUIDs and 1 intermediate memory UUID with `invalid_or_unrecognized_ids: []` and `hindsight_sync_status: synced`, while strictly forbidding agents from mutating PostgreSQL rows.

---

## Experiment 1: Temporal Knowledge Validity

### Setup & Baseline Fairness
- **Dataset:** Identical records seeded by unmodified `demo.seed(db)` (`Payment API v2`, `Payment SDK checkout dependency`, `Scholarship deadline`, `Store opening hours`, 6 decisions, 7 dependency edges), plus one deliberately stale-status explicitly expired memory (`Legacy Payment API v1 notice`, stored `status="valid"`, `expires_at = now - 1 day`) and one unanchored rumor fragment.
- **Unfiltered Baseline:** Returns all 5 candidate objects returned by semantic similarity search for query `"Payment API"` without lifecycle reconciliation. (This accurately models standard vector-store / RAG recall where semantic relevance is the sole ranking signal; it is not artificially weakened.)
- **EXPIRY Trust-Aware Retrieval:** Exact unmodified `memories.recall()` reconciling those exact same 5 candidate objects against PostgreSQL and `calculate_expiry()`.

### Contradiction Detection Results (Unmodified `create_evidence`)

| Test Case | Source Reliability | Expected | Actual Assessment | Verification Status | Replacement Created |
| --- | ---: | --- | --- | --- | --- |
| `low_rel_contradiction` (Payment API → v3) | 55% | Not confirmed | `insufficient` | `pending` | `False` |
| `unrelated_high_rel` (Office wifi password) | 90% | Unrelated | `unrelated` | `pending` | `False` |
| `supporting_claim` (Scholarship remains June 30) | 92% | Supporting | `supporting` | `pending` | `False` |
| `confirmed_api_v3` (Discontinued v2, v3 required) | 90% | Confirmed | `confirmed` | `confirmed` | `True` (`v1 → v2`) |

### Retrieval Comparison (Query: `"Payment API"`, 5 Identical Candidates)

| Metric | Unfiltered Semantic Baseline | EXPIRY Trust-Aware Recall |
| --- | ---: | ---: |
| Total candidates considered | 5 | 5 |
| Correct current valid claims returned as trusted | 2 (`v3` replacement, `Payment SDK`) | 2 (`v3` replacement, `Payment SDK`) |
| Superseded claims returned as trusted (`Payment API v2`) | **1 (false trust)** | **0** (moved to `excluded_memories`) |
| Explicitly expired claims returned as trusted (`Legacy v1`) | **1 (false trust)** | **0** (moved to `excluded_memories`) |
| Unanchored/unmatched fragments returned as trusted | **1 (unverified)** | **0** (moved to `unmatched_memories`) |
| Historical `v2` record preserved in DB | N/A | **Yes** (`status="superseded"`, `superseded_by → v3`) |
| Version lineage recorded | No | **Yes** (`1 -> 2`) |

### Bug Found & Fixed During Post-Audit Patch (`backend/app/routers/memories.py`)
Originally, when `Legacy Payment API v1 notice` had stored `status="valid"` but `expires_at <= now`, `calculate_expiry()` correctly excluded it from `trusted_memories`, **but** line 174 formatted the explanation as `"Authoritative PostgreSQL status is valid"`.

**Patch Applied & Verified:** `memories.py` now computes `effective_status` from `expiry["status"]` whenever the calculated status is `superseded`, `expired`, or `unverified`, and returns both `status: "expired"` and `stored_status: "valid"` with explanation:
> `"Computed expiry status is expired (stored status was valid)"`

Verified by `test_recall_exclusion_reason_uses_computed_expiry_status` and rerun of `run_evaluation.py`.

---

## Experiment 2: Decision Consequence Analysis

All three seeded scenarios were evaluated via unmodified `dependencies.impact(memory_id, db)`.

| Scenario | Source Memory | Expected Decisions | Actual Decisions | Intermediate Memories | Missed | False Positives | Max Hops | Paths | Cycle-Safe |
| --- | --- | --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| Payment API compatibility | `Payment API v2 supported` | Billing service, Subscription renewal, Mobile payment module, Checkout integration | Billing service, Subscription renewal, Mobile payment module, Checkout integration | `Payment SDK checkout dependency` | 0 | 0 | **2** | 5 | `True` |
| Scholarship deadline | `Scholarship deadline` | Fictional scholarship application plan | Fictional scholarship application plan | None | 0 | 0 | 1 | 1 | `True` |
| Business operating hours | `Store opening hours` | Fictional shopping plan | Fictional shopping plan | None | 0 | 0 | 1 | 1 | `True` |

### Explicit Cycle-Protection Test (Fixed)
Injected reverse edge `Payment SDK checkout dependency → Payment API v2 supported` and re-ran `dependencies.impact()`:
- **Before Patch:** Terminated safely (`cycles_protected: true`), but `affected_count` returned `6` because the root memory (`Payment API`) was appended via the back-edge.
- **After Patch (`dependencies.py`):** Explicitly skips `target == memory_id` inside `traverse()`. Re-running yields `cycles_protected: true` and **`affected_count: 5`** (4 decisions + 1 intermediate SDK memory; root excluded).

### Evidence Propagation Separation (Fixed)
- **Before Patch (`evidence.py`):** `affected_decisions` returned all affected node IDs (both intermediate memories and decisions), and `propagate()` was called twice (before and after `db.commit()`).
- **After Patch:** `propagate()` now returns `(affected_decisions, affected_memories, paths)` — keeping `affected_decisions` strictly Decision UUIDs (preserving frontend compatibility), exposing `affected_memories` separately for intermediate memories, and skipping the redundant post-commit traversal when already computed.

Verified by `test_dependency_impact_cycle_excludes_root_memory` and `test_evidence_separates_affected_decisions_and_memories`.

---

## Experiment 3: Hindsight Learning (Controlled Ablation)

To test whether Hindsight genuinely drives revalidation interval changes—or merely echoes PostgreSQL counts—we ran 5 isolated variants of unmodified `learning.recalculate("software apis")` starting from `previous_interval = 30`.

| Variant | Structured DB Events (Fail / Pass) | Hindsight Status | Experiences Recalled | Previous Interval | New Interval | `influenced_by_hindsight` | Memory Updated To |
| --- | --- | --- | ---: | ---: | ---: | --- | ---: |
| **A: Hindsight Outage** | 2 / 1 | `failed:ConnectionError` | 0 | 30d | **30d** | `False` | 30d |
| **B: Empty Recall** | 2 / 1 | `succeeded` | 0 | 30d | **30d** | `False` | 30d |
| **C: Failure Excerpt** | 2 / 1 | `succeeded` | 1 | 30d | **22d** | `True` | 22d |
| **D: Success Excerpt w/ DB Failures** | 2 / 1 | `succeeded` | 1 | 30d | **30d** | `False` | 30d |
| **E: Failure Keyword w/ 0 DB Failures** | **0 / 1** | `succeeded` | 1 | 30d | **22d** | `True` | 22d |

### Causal Finding
- Comparing **A/B vs. C** with **identical PostgreSQL history (2 failures, 1 success)** proves the interval change (`30d → 22d`, `int(30 * 0.75)`) **requires** Hindsight-recalled text.
- Comparing **B vs. E** proves that even with **0 DB failure events**, a recalled Hindsight excerpt containing `"discontinued"` triggers the reduction (`30d → 22d`).
- Comparing **D** confirms the increase branch (`int(old * 1.10)`) is guarded by `failures <= successes`, preventing optimistic drift when DB failures exceed successes.

### Live Hindsight Cloud Temporary-Bank Experiment (Genuine Network Integration)

Separate from the mocked ablation table above, we executed a **live retain → recall → learning recalibration** round-trip against Hindsight Cloud using an isolated temporary bank ID (production `HINDSIGHT_BANK_ID` and `backend/.env` untouched):

| Field | Measured Value |
| --- | --- |
| Temporary Bank ID | `expiry-eval-temp-13db2be8` |
| Production Bank Touched | **`False`** |
| Temp Bank Deleted After Test | **`True`** (`client.delete_bank`) |
| Live Retain + Recall Elapsed Time | **`5,784 ms`** |
| Isolated DB Events (Identical Before/After) | `2` failure events (`failure`, `contradiction_confirmed`), `0` successes |
| Before Retain (`0` recalled items) | `30d → 30d` (`influenced_by_hindsight: false`) |
| After Retain (`1` live distilled item recalled) | **`30d → 22d`** (`influenced_by_hindsight: true`) |
| Actual Hindsight-Synthesized Excerpt | *"Payment API v2 was discontinued and replaced by v3 before the scheduled revalidation. \| The API was outdated."* |

> **Evidence Distinction:** Variants A–E are deterministic **mocked-payload unit ablations** isolating every branch of `learning.recalculate()`. The temporary-bank test above is **live Hindsight Cloud integration evidence** confirming end-to-end semantic retain, distillation, recall, and interval recalibration (`30d → 22d`).

### Honest Critique of Experiment 3
The learning policy is **keyword-gated** over the first 5 recalled Hindsight excerpts (`"outdated"`, `"failed"`, `"failure"`, `"contradiction"`, `"superseded"`, `"discontinued"` vs. `"success"`). It is genuinely Hindsight-triggered and fail-closed on outage, but it is **not** statistical Bayesian updating, learned ML weighting, or structured event-type extraction from Hindsight metadata.

---

## Experiment 4: Live Multi-Agent Collaboration (Band.ai `Tom` & `Jerry`)

Read-only audit of persisted PostgreSQL records via `GET /api/collaboration` (`9` total tasks recorded across development and verification; zero new live mutations executed during this audit).

### Latest Verified End-to-End Run (`0c62fb7a-d1d1-4b1e-a42e-a03643d790dd`)

| Field | Measured / Persisted Value |
| --- | --- |
| Task ID | `0c62fb7a-d1d1-4b1e-a42e-a03643d790dd` |
| Target Memory | `ef78e0d1-8dda-46cf-836b-e89547e2da33` (`Payment API v2`, scenario 15, `status=superseded`) |
| Agents | `@pramikaranjith/tom` (validation) → `@pramikaranjith/jerry` (dependency impact) |
| Execution Status | `completed` |
| Duration | **`39,439 ms`** (39.44 s) |
| Timeline Messages | `3` (outbound prompt → Tom reply → Jerry reply) |
| Hindsight Retention | `synced` |
| Tom Verdict | `contradicted` · Confidence: `95.0` · `contradicts_current_claim: true` · `schema_validated: true` |
| Tom Rationale | *"The confirmed Official API Changelog entry says v2 was discontinued and v3 is required. The pending operator submission repeats that statement and adds no independent confirmation."* |
| Jerry Severity | `high` · `schema_validated: true` · `invalid_or_unrecognized_ids: []` |
| Jerry Affected Memory IDs | `["290e45b9-c42a-4de7-8708-65f56b559af6"]` (`Payment SDK checkout dependency`) |
| Jerry Affected Decision IDs | **4/4 exact match:** `e7ca4dab...` (Billing), `3071a55b...` (Subscription renewal), `8587639e...` (Mobile payment), `a0df8695...` (Checkout integration) |
| Jerry Mitigations | Prioritize review of billing, mobile payments, and Payment SDK memory; revalidate checkout integration; review and test subscription renewal flow. |

### Historical Failed / Partial Runs Preserved (Engineering Honesty)
| Task ID | Status | Duration | Issue Observed | Resolution in Later Runs |
| --- | --- | ---: | --- | --- |
| `9169f647...` | `failed` | 2 ms | `BAND_API_KEY` not configured | Secret configured server-side; clean fail-closed error handling verified |
| `00df1d31...` | `completed` | 29,697 ms | Empty dependency list `[]` passed for v3 replacement; raw `@[[uuid]]` Band mention tags leaked into `impact_summary` | Added ancestor lineage traversal (`collaboration.py:84-98`) and mention stripping (`clean_band_text`) |
| `e30f6664...` | `completed` | — | Intermediate empty-dependency response (`insufficient_data`) | Resolved in `e2d10352` (`42.4s`) and `0c62fb7a` (`39.4s`) |

### Deterministic vs. Advisory Separation
- **Deterministic Backend (Authoritative):** `assess_evidence()`, `calculate_expiry()`, `propagate()`, PostgreSQL status transitions (`valid → superseded`), and `at_risk` decision mutations.
- **Band.ai Agents (Advisory Only):** Tom and Jerry never write to PostgreSQL. Their outputs are parsed, checked against known memory/decision UUIDs (flagging any fabricated ID in `invalid_or_unrecognized_ids`), stored in `agent_collaborations`, and optionally retained in Hindsight.

---

## Genuine Source Code Snippets

### 1. Deterministic Contradiction Engine (`backend/app/services/contradiction_engine.py:4-20`)
```python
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
```

### 2. Trust-Aware Recall Reconciliation (`backend/app/routers/memories.py:173-189`, Patched)
```python
else:
    effective_status = expiry["status"] if expiry["status"] in ("superseded", "expired", "unverified") else (match.status or expiry["status"])
    if match.status and match.status != effective_status:
        reason = f"Computed expiry status is {effective_status} (stored status was {match.status})"
    else:
        reason = f"Authoritative status is {effective_status}"
    excluded.append({
        "text": text,
        "memory_id": match.id,
        "title": match.title,
        "category": match.category,
        "status": effective_status,
        "stored_status": match.status,
        "calculated_status": expiry["status"],
        "superseded_by": match.superseded_by,
        "reason": reason,
    })
```

### 3. Hindsight-Driven Interval Recalculation (`backend/app/routers/learning.py:43-58`)
```python
combined = " ".join(excerpts).lower()
recalled_failure = any(
    word in combined for word in ("outdated", "failed", "failure", "contradiction", "superseded", "discontinued")
)
recalled_success = "success" in combined
if hindsight_status == "succeeded" and recalled_failure:
    new = max(7, int(old * 0.75))
    rationale = "Actual Hindsight recall contained failure/outdated experience excerpts; interval reduced."
elif hindsight_status == "succeeded" and recalled_success and failures <= successes:
    new = min(365, int(old * 1.10))
    rationale = "Actual Hindsight recall contained success experiences; interval gradually increased."
else:
    new = old
```

---

## Architecture & Data-Flow

```mermaid
flowchart LR
    UI["Next.js 16 UI\n(Butter Yellow / Navy / Periwinkle)"] --> API["FastAPI v0.2.0"]
    API --> PG["PostgreSQL\n(Authoritative Claims, Evidence,\nDecisions, Dependencies, Audit)"]
    API --> EE["Deterministic Engines\n(Expiry · Contradiction · Impact)"]
    API --> HS["Hindsight Cloud\n(Semantic Retain & Recall,\nExperience Memory)"]
    API --> BA["Band.ai Bridge\n(Tom & Jerry Advisory Agents)"]
    BA -->|"Validated JSON + ID Check"| PG
    BA -->|"Retain Verified Outcome"| HS
    HS -->|"Recalled Excerpts"| API
    EE --> PG
```

---

## Reproducible Commands

```bash
# 1. Existing + audit-fix backend regression test suite (23 tests, isolated SQLite — 23 passed in 1.01s)
cd /Users/pramikaranjith/EXPIRY/EXPIRY/backend
.venv/bin/python -m pytest tests -v

# 2. Isolated evaluation harness (Experiments 1–3, sqlite:///:memory:, zero live writes)
/Users/pramikaranjith/EXPIRY/EXPIRY/backend/.venv/bin/python \
  /Users/pramikaranjith/.gemini/antigravity/brain/ceb9d14c-2309-4b67-9ce8-8e68b202e761/scratch/run_evaluation.py

# 3. Read-only live backend health & collaboration audit
curl -s http://127.0.0.1:8000/api/health
curl -s http://127.0.0.1:8000/api/collaboration | head -c 1000
```

---

## Verified Screenshot Evidence (Captured Earlier in Session)
- **Evidence Centre (`1280×800`, Butter Yellow × Midnight Navy × Muted Periwinkle):**
  `/Users/pramikaranjith/.gemini/antigravity/brain/ceb9d14c-2309-4b67-9ce8-8e68b202e761/browser_evidence/0196a61e-6b74-4b1e-a153-c40e70cbda58/final_step_27.png`
- **System Status (mobile `390×844`, `Healthy`, `19/19` Hindsight synced, Band.ai `Connected`):**
  `/Users/pramikaranjith/.gemini/antigravity/brain/ceb9d14c-2309-4b67-9ce8-8e68b202e761/browser_evidence/ee54853e-18f1-4c7b-861d-7161305c480b/final_step_27.png`

---

## What Hindsight Contributes Beyond PostgreSQL

| Capability | PostgreSQL Alone | Hindsight Cloud Added |
| --- | --- | --- |
| Exact triple & status storage (`valid`, `superseded`, `expired`) | **Strong** (authoritative source of truth) | Not authoritative |
| Natural-language semantic recall across phrased queries | Weak (`ILIKE` substring only) | **Strong** (vector/semantic matching across natural phrasing) |
| Cross-episode experience memory retrieval | Requires structured SQL schema per event type | **Strong** (recalls free-text validation & contradiction history) |
| Adaptive trigger in `learning.py` | Counted for stats, **does not trigger** interval change alone | **Required trigger** for `30d → 22d` recalibration |
| Multi-agent outcome retention | Persisted locally in `agent_collaborations` | Indexed for future semantic recall across tasks |

---

## Known Limitations & Remaining Work

1. **Rule-based contradiction detection:** `contradiction_engine.py` uses case-insensitive substring matching (`subject in content`, `predicate in content`, `value not in content`) plus a version regex `\bv\d+(?:\.\d+)*\b`. Paraphrased contradictions without exact subject/predicate terms fall through to `"possible"`.
2. **Keyword-gated learning policy:** `learning.py` scans recalled excerpt text for 6 failure keywords. Subtle phrasing or negation (e.g., `"no outdated values found"`) could falsely match `"outdated"`.
3. **Live DB demo duplication history:** Repeated test runs accumulated 17 `software apis` memories (9 `superseded`, 8 `valid`) across multiple scenario numbers (`scenario 5/7/11/13/15`) in the live PostgreSQL instance—preserving full audit history, though noisier for demos without cleanup.
4. **Evaluation scale:** Current scenarios test 4 seeded memories and 6 decisions; large-scale latency/recall precision benchmarks (e.g., 10k+ memories) were not run.
5. **Previously Identified Bugs — RESOLVED:** Exclusion reason string accuracy (`memories.py`), cycle root self-inclusion (`dependencies.py`), and `affected_decisions` vs. `affected_memories` separation (`evidence.py`) are all fixed and covered by `backend/tests/test_audit_fixes.py`.

---

## Independent Critique (Skeptical Competition Judge View)

- **Strengths:** Rare engineering discipline—real separation of authoritative state vs. semantic recall, genuine fail-closed handling when Hindsight or Band is down, transparent preservation of superseded history, zero hallucinated agent IDs (`invalid_or_unrecognized_ids: []`), and clean non-destructive read-only future simulation.
- **Weaknesses:** Calling the current `contradiction_engine.py` or `learning.py` "AI-powered" or "adaptive ML" would overclaim. Both are clean, deterministic heuristics wrapping Hindsight semantic recall. A judge who reads the source code will reward **honest positioning** (*"deterministic lifecycle guardrails around semantic memory"*) far more than inflated terminology.
- **Fastest High-Impact Post-Audit Improvements:**
  1. Fix `memories.py:174` to report `expiry["status"]` when `match.status` is stale.
  2. Replace keyword scanning in `learning.py` with structured metadata tags returned by Hindsight or negate-aware parsing.
  3. Exclude `memory_id` from `affected` in `dependencies.impact()` and split `affected_decisions` vs. `affected_memories` in `evidence.py`.

---

## Recommendations for the Technical Article (`article.md`)

Based strictly on verified evidence above:
1. **Lead with the failure mode**, not hype: show Experiment 1's `2/5` false-trust rate in unfiltered semantic recall vs. `0/5` in EXPIRY trust-aware recall.
2. **Be radically honest about heuristics:** explicitly note that contradiction detection is deterministic string + threshold rules (`>= 70%`) and learning is keyword-gated over recalled Hindsight excerpts—explain *why* predictable guardrails matter in production.
3. **Include the Experiment 3 ablation table** (Variants A–E) so readers see the exact causal proof that Hindsight recall—not just SQL counters—triggers the `30d → 22d` adjustment, while openly acknowledging the keyword-sensitivity limitation.
4. **Show the real Band.ai iteration:** contrast the early `00df1d31` bug (empty dependencies `[]` and raw `@[[uuid]]` leak) with the verified `0c62fb7a` run (`39.4s`, `4/4` decision UUIDs validated, `hindsight_sync_status: synced`).
5. **Avoid claiming production scale, ML benchmarks, or LLM contradiction reasoning** that the current repository does not implement.
