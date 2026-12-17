# EXPIRY API Contract

Base URL: `http://localhost:8000`. Interactive schemas: `/docs`, `/openapi.json`.

## Status and error conventions

Memory statuses: `valid`, `at_risk`, `expired`, `superseded`, `unverified`.
Evidence assessments: `confirmed`, `possible`, `supporting`, `unrelated`, `insufficient`.
Standard FastAPI errors:
`{"detail":"..."}` (404/422). Hindsight sync/recall outages use 502 with detail containing the exception type.

## System

- `GET /` — example `{"project":"EXPIRY","tagline":"Even knowledge has an expiry date.","status":"online"}`
- `GET /health`, `GET /api/health` — health object:
  `{"status":"healthy|degraded","version":"0.2.0","database":"reachable|unreachable (...)","hindsight":{"configured":true,"reachable":true}}`

## Memories

- `GET /api/memories?status=&category=&limit=100&offset=0`
  response `{"items":[Memory],"count":number}`. Query bounds: limit 1–1000.
- `POST /api/memories` body:
  `{"title":string,"content":string,"category":"general","subject":string|null,"predicate":string|null,"value":string|null,"source":string|null,"source_reliability":50,"expires_at":datetime|null,"revalidation_interval_days":30,"verified":false}`
  title/content are required. Reliability 0–100, interval 1–3650.
- `GET /api/memories/{id}` — Memory plus `expiry:{validity_score,status,breakdown,reason_codes,explanation,recommended_action,next_verification_date}`.
- `PATCH /api/memories/{id}` — optional title/content/category/subject/predicate/value/source/source_reliability/expires_at/revalidation_interval_days/status.
- `POST /api/memories/{id}/validate?outcome=success&reason=` — `{"memory":Memory,"validation":{"previous_status":string,"resulting_status":string}}`; repeated equivalent event within five minutes returns `duplicate:true`.
- `POST /api/memories/{id}/sync` — `{"sync_status":"synced|failed"}`; outage 502.
- `POST /api/memories/recall` body `{"query":string,"limit":20}`.
  Successful shape: `{"trusted_memories":[{"text":string,"memory_id":uuid,"status":"valid|at_risk","validity_score":number}], "excluded_memories":[{"text":string,"memory_id":uuid,"status":string,"calculated_status":string,"reason":string}], "unmatched_memories":[{"text":string,"reason":string}]}`
  No trusted knowledge: `{"status":"insufficient_trusted_knowledge","trusted_memories":[],"excluded_memories":[],"unmatched_memories":[]}`.

## Evidence

- `GET /api/evidence?memory_id=`
- `POST /api/evidence` body:
  `{"memory_id":uuid,"content":string,"source":string|null,"reliability":50,"observation_at":datetime|null,"effective_at":datetime|null,"evidence_type":"observation","replacement_value":string|null,"replacement_content":string|null}`
- `GET /api/evidence/{id}`

Evidence create response includes evidence fields plus `replacement_memory_id:string|null`,
`hindsight_sync:"synced"|"not_attempted"| "failed:<exception>"`, and
`affected_decisions:[uuid]`. Equivalent resubmission returns the existing evidence fields,
`duplicate:true`, `replacement_memory_id`, and `message`.

Reliable replacement evidence creates a version+1 memory, sets the original
`status:"superseded"` and `superseded_by`, records a validation event, and propagates
dependency impact. Ambiguous/untrusted evidence does not.

## Decisions

- `GET /api/decisions` — `{"items":[Decision]}`
- `POST /api/decisions` body `{"title":string,"description":string|null}` — Decision.

## Dependencies

- `GET /api/dependencies` — `{"items":[Dependency]}`
- `POST /api/dependencies` body
  `{"source_memory_id":uuid,"dependent_memory_or_decision_id":uuid,"relationship_type":"depends_on","impact_severity":"medium","description":string|null}`
- `DELETE /api/dependencies/{id}` — `{"deleted":id}`
- `GET /api/dependencies/graph` —
  `{"nodes":[{"id":uuid,"type":"memory|decision","label":string,"status":string}], "edges":[{"id":uuid,"source":uuid,"target":uuid,"relationship":string}]}`
- `GET /api/dependencies/impact/{memory_id}` —
  `{"memory_id":uuid,"affected":[uuid],"paths":[[uuid]],"cycles_protected":true}`.

## Learning

- `GET /api/learning/profiles` — `{"items":[LearningProfile]}`
- `GET /api/learning/history` — `{"items":[ValidationEvent]}`
- `POST /api/learning/recalculate` body `{"category":string}`:
  `{"category":string,"previous_verification_interval":number,"new_verification_interval":number,"number_of_relevant_experiences_recalled":number,"hindsight_status":"succeeded|failed:<exception>","learning_rationale":string,"supporting_experience_excerpts":[string],"before_and_after":{"before":number,"after":number},"influenced_by_hindsight":boolean}`
  An outage or non-actionable recall leaves interval unchanged and must not be reported as learning.

## Dashboard

`GET /api/dashboard`:
`{"memory_count":number,"status_distribution":object,"category_distribution":object,"decision_count":number,"evidence_count":number,"recent_activity":[ValidationEvent],"learning_profiles":number,"upcoming_verifications":[{"id":uuid,"title":string,"next_verification":datetime|null}]}`

## Simulation

- `POST /api/simulation` body `{"future_date":datetime}`
- response:
  `{"projected":true,"database_mutated":false,"future_date":datetime,"counts":object,"memories":[{"memory_id":uuid,"title":string,"projected":ExpiryResult}],"affected_decisions":[{"id":uuid,"title":string,"status":string}]}`

## Demo

- `POST /api/demo/seed` — no body. Initial/active response:
  `{"seeded":true,"memory_ids":[uuid],"warning":"All records are explicitly fictional or simulated."}`
  Repeat response: `{"seeded":false,"reason":"Initial payment API demo already exists","memory_ids":[uuid]}`.

### Fictional Payment API workflow

1. `POST /api/demo/seed`.
2. `GET /api/decisions`.
3. `POST /api/evidence` with a reliable replacement:
   `{"memory_id":"<fictional payment API id>","content":"Fictional Payment API v2 has been discontinued and Payment API v3 is required.","source":"fictional demo","reliability":90,"replacement_value":"v3","replacement_content":"Fictional scenario: Payment API v3 is required."}`
4. Read old memory and replacement via `/api/memories/{id}`.
5. `GET /api/dependencies/impact/{old_memory_id}`.
6. `POST /api/learning/recalculate {"category":"software apis"}`.
7. `POST /api/memories/recall {"query":"Payment API","limit":20}` to reconcile old/replacement records.
8. `POST /api/simulation {"future_date":"2027-01-01T00:00:00Z"}`.

The seed is repeatable and does not reset unrelated data. A completed payment
scenario can seed another labeled cycle rather than deleting prior records.
