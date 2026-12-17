# EXPIRY

> **Even knowledge has an expiry date.**

EXPIRY is a temporal knowledge intelligence platform powered by **FastAPI**, **PostgreSQL**, **Hindsight Cloud**, **Band.ai**, and **Next.js**. Instead of treating AI memory as static truth forever, EXPIRY tracks claim lifespans, detects contradictions from new evidence, traces downstream decision impact across multi-hop dependencies, learns optimal revalidation cadences from past experiences, and coordinates multi-agent reviews without compromising authoritative database integrity.

---

## Problem Statement

Modern AI agents and RAG pipelines store facts in vector databases without knowing **when** knowledge becomes stale, **whether** new documentation contradicts older claims, or **which** engineering and business decisions break when an underlying assumption expires. As a result, agents confidently surface deprecated APIs, retired policies, and outdated operational parameters long after reality has changed.

## Innovation

EXPIRY introduces a **dual-plane epistemic architecture** that pairs an authoritative PostgreSQL state machine with experiential memory in Hindsight Cloud and optional multi-agent triage in Band.ai:

1. **Temporal Decay & Adaptive Validity:** Every memory carries a structured claim (`Subject → Predicate → Value`), source reliability score, validity score, and dynamic revalidation interval (`7–3650` days).
2. **Evidence-Driven Supersession:** High-reliability contradictory evidence (`≥ 70%`) deterministically retires outdated claims (`status: superseded`), links an active `version + 1` replacement, preserves full version lineage, and propagates risk downstream.
3. **Experiential Learning via Hindsight Cloud:** Validation successes and contradictions are retained in Hindsight and recalled per category to dynamically calibrate future revalidation intervals (memory plasticity).
4. **Trust-Aware Retrieval:** Semantic candidates retrieved from Hindsight are reconciled against PostgreSQL status before answering user queries—explicitly surfacing why superseded or expired claims were excluded.
5. **Advisory Multi-Agent Collaboration via Band.ai:** `@pramikaranjith/tom` (Knowledge Validation) and `@pramikaranjith/jerry` (Dependency Impact) collaborate in a Band room over structured `<untrusted_data>` payloads and persist validated advisory reports alongside Hindsight retention, while deterministic backend rules retain sole authority over database state transitions.

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js 16 Workspace<br/>9 Action-First Views"] --> API["FastAPI Backend (v0.2.0)<br/>REST API & Validation Rules"]

    subgraph Core["Authoritative Engines & Storage"]
        API --> DB[("PostgreSQL<br/>Memories · Evidence · Decisions<br/>Dependencies · Collaborations")]
        API --> Engines["Expiry · Contradiction<br/>Dependency · Simulation Engines"]
        Engines --> DB
    end

    subgraph Memory["Experiential Memory"]
        API <-->|"Retain & Recall<br/>(hindsight-client)"| HS["Hindsight Cloud<br/>Category Learning & Semantic Recall"]
    end

    subgraph Agents["Optional Advisory Collaboration"]
        API -->|"Prompt + Dependencies"| Band["Band.ai Room"]
        Band --> Tom["@pramikaranjith/tom<br/>Claim Validation"]
        Tom -->|"Forwards Dependencies"| Jerry["@pramikaranjith/jerry<br/>Impact Triage"]
        Jerry --> Band
        Band -->|"Validated Reports"| API
        API -->|"Retain Outcome"| HS
    end
```

---

## Features & Workspace Pages

EXPIRY features nine interconnected pages structured around **action-first workflows**, contextual **How It Works** tutorials, and **progressive disclosure** for detailed telemetry:

| Route | Page | Core Capabilities |
| :--- | :--- | :--- |
| `/` | **Overview** | Action-first dashboard with Next Recommended Action, Urgent Attention queue, live 7-step Guided Journey, and expandable Knowledge Overview (KPI strip, interactive Cortex graph, lifecycle curve, verification schedule). |
| `/vault` & `/add-memory` | **Memory Vault** | Searchable knowledge archive, interactive first-memory tutorial, plain-English Record Inspector, inline edit, validation triggers (`Verify Valid` / `Flag At-Risk`), version lineage, and Hindsight sync. |
| `/evidence` | **Evidence Centre** | Guided contradiction workflow (`Select Memory → Add Evidence → Evaluate → Review Results → Band Collaboration`), reliable supersession, affected decisions preview, and live Tom & Jerry panel. |
| `/impact` | **Impact Atlas** | Prioritized Affected Decisions & Consequences upfront (`Review Impact` / `Inspect Dependencies`), dependency edge linker, and expandable interactive React Flow topology graph. |
| `/learning` | **Learning Lab** | Plain-English category learning insights, Hindsight recall execution (`Recalculate Policy`), Before → After cadence deltas, and expandable calibration history. |
| `/simulator` | **Time Simulator** | Read-only temporal projection (`database_mutated: false`) across horizon presets (`+14d` to `+365d`) or custom dates, projected expirations, decision exposure, and expandable breakdown chart. |
| `/trust` | **Trust Query** | Natural-language question composer that reconciles Hindsight semantic recall against PostgreSQL status and separates trusted answers from excluded outdated claims. |
| `/demo` | **Demo Studio** | Interactive 8-stage walkthrough of the fictional `Payment API v2 → v3` scenario (`Start Demo`, `Previous Step`, `Next Step`, `Replay`, `Finish Demo`, and raw API JSON inspector). |
| `/status` | **System Status** | Live health checks for FastAPI, PostgreSQL, Hindsight Cloud, Dependency/Learning engines, Band.ai agents, pending Hindsight sync controls, and expandable diagnostics. |

---

## Hindsight Integration

Implemented in [`backend/app/services/hindsight_service.py`](backend/app/services/hindsight_service.py) using `hindsight-client==1.3.2`:

- **Retention:** New memories, confirmed replacement evidence, validation events, and completed Band collaboration summaries are persisted to the configured Hindsight bank (`HINDSIGHT_BANK_ID`).
- **Adaptive Learning Recall:** `POST /api/learning/recalculate` queries Hindsight for prior validation/contradiction experiences in a target category (`e.g. software apis`) and adjusts the recommended verification interval (`7–3650` days). Outages safely preserve existing intervals without fabricating learning.
- **Trust-Aware Recall:** `POST /api/memories/recall` combines semantic recall from Hindsight with authoritative PostgreSQL state filtering so superseded and expired memories are excluded with explicit reasons.

---

## Band.ai Multi-Agent Collaboration (`Tom` & `Jerry`)

Implemented across [`backend/app/services/band_service.py`](backend/app/services/band_service.py), [`backend/app/routers/collaboration.py`](backend/app/routers/collaboration.py), and [`frontend/app/components/collaboration-panel.tsx`](frontend/app/components/collaboration-panel.tsx):

- **Agents:** `@pramikaranjith/tom` (Knowledge Validation) and `@pramikaranjith/jerry` (Downstream Dependency Impact), running via a local Band SDK runner (`~/band-demo/tom-jerry-agents/`).
- **Workflow & Security Controls:**
  1. Collects the target memory, associated evidence, and full direct/indirect dependency graph (including `superseded_by` lineage traversal) from PostgreSQL.
  2. Frames all memory and evidence content inside `<untrusted_data>` tags to prevent prompt injection.
  3. Instructs Tom to validate the claim and explicitly forward the full `DEPENDENCIES` JSON array and schema to Jerry in the Band room.
  4. Validates Tom's and Jerry's JSON responses against valid PostgreSQL memory/decision UUIDs (stripping `@[[uuid]]` mention tokens and filtering out unrecognized IDs).
  5. Persists full collaboration telemetry (`agent_collaborations` table: task status, duration, room URL, Tom/Jerry structured reports, cleaned timeline, error details) and retains outcomes in Hindsight.
  6. Keeps deterministic validation independent—if Band is unavailable or times out, EXPIRY core validation continues working normally.

---

## Technology Stack

- **Frontend:** Next.js `16.5.2` (App Router, Turbopack), React `19.3.1`, TypeScript `5`, Tailwind CSS `4.3.3`, `@xyflow/react` `13.1.0`, `recharts` `3.11.3`, `lucide-react` `1.93.0`
- **Backend:** FastAPI `0.168.1`, Uvicorn `0.58.0`, SQLAlchemy `2.1.10`, Pydantic `2.14.4`, psycopg `3.3.10`, httpx `0.29.0`, `hindsight-client` `1.3.2`
- **Database:** PostgreSQL
- **Multi-Agent Bridge:** Band.ai REST API (server-side `BAND_API_KEY`)
- **Testing:** Pytest `9.2.0`, ESLint `9.39.5`, TypeScript `tsc`

---

## Installation & Startup

### 1. Environment Variables

Create `backend/.env` with your local configuration (**never commit `.env` or paste real keys into source files**):

```env
DATABASE_URL=postgresql+psycopg://<USER>:<PASSWORD>@localhost:5432/expiry
HINDSIGHT_BASE_URL=https://api.hindsight.example
HINDSIGHT_API_KEY=<YOUR_HINDSIGHT_API_KEY>
HINDSIGHT_BANK_ID=expiry-demo
CORS_ORIGINS=http://localhost:3000

# Optional Band.ai server-side configuration
BAND_REST_URL=https://app.band.ai
BAND_API_KEY=<YOUR_BAND_API_KEY>
BAND_AUTH_MODE=user
BAND_TOM_HANDLE=@pramikaranjith/tom
BAND_JERRY_HANDLE=@pramikaranjith/jerry
BAND_ROOM_ID=
BAND_POLL_INTERVAL_SECONDS=2.0
BAND_TASK_TIMEOUT_SECONDS=90.0
BAND_MAX_RETRIES=3
```

Optional frontend environment variable in `frontend/.env.local` (defaults to `http://localhost:8000`):

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### 2. Backend Setup & Run

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Interactive API docs are available at `http://localhost:8000/docs` and documented in [`backend/API_CONTRACT.md`](backend/API_CONTRACT.md).

### 3. Frontend Setup & Run

```bash
cd frontend
npm install
npm run build
npm run start -- -p 3000
```

Open `http://localhost:3000` in your browser. *(For active multi-agent collaboration, ensure your Band agent runner for `@pramikaranjith/tom` and `@pramikaranjith/jerry` is running.)*

---

## Running the Fictional Payment API `v2 → v3` Demo

### Option A — Interactive 8-Stage Walkthrough (`/demo`)
1. Navigate to **`http://localhost:3000/demo`**.
2. Click **Start Demo** (or **Auto-Run Complete 8-Stage Story**) and step through with **Next Step** / **Previous Step**:
   - Seeds fictional `Payment API v2`, `Payment SDK checkout dependency`, and downstream decisions.
   - Submits high-reliability (`90%`) `v3` discontinuation evidence, superseding `v2 → v3`.
   - Traces direct and multi-hop dependency exposure across 4 decisions (`Billing service`, `Subscription renewal`, `Mobile payment module`, `Checkout integration`).
   - Recalculates category cadence via Hindsight Learning Lab, verifies Trust Query excludes superseded `v2`, and executes a read-only 2027 Time Simulation.

### Option B — Evidence Evaluation + Live Band.ai Collaboration (`/evidence`)
1. Navigate to **`http://localhost:3000/evidence`**.
2. Click **Load Payment API v2 → v3 Demo** to reproducibly provision an active `v2` claim linked to downstream decisions and prefill the contradictory `v3` changelog submission.
3. Click **Evaluate & Submit Evidence** to confirm the contradiction and supersede `v2 → v3`.
4. Scroll to **Band.ai Multi-Agent Collaboration** and click **Run Collaborative Analysis** to dispatch Tom and Jerry live and inspect their structured verdict, affected decision/memory chips, and Hindsight retention status.

---

## Verified Test & Live Integration Results

All checks below were executed against the completed codebase:

| Check | Scope / Command | Observed Result |
| :--- | :--- | :--- |
| **Backend Regression Suite** | `cd backend && .venv/bin/python -m pytest tests -v` | **20 passed in 0.91s** (`test_collaboration.py`, `test_expiry.py`, `test_refinements.py`, `test_services.py`; `0` failures, `0` skipped) |
| **Frontend Typecheck** | `cd frontend && npx tsc --noEmit` | **Passed** (exit code `0`) |
| **Frontend Lint** | `cd frontend && npm run lint` | **Passed** (exit code `0`, `0` errors, `0` warnings) |
| **Frontend Production Build** | `cd frontend && npm run build` | **Passed** (exit code `0`, Turbopack production build succeeded) |
| **Live Hindsight + Band E2E Run** | Task `294f6e42-2637-48da-8cc5-46db8f855e6a` via UI (`/evidence`) | **Completed in 42.9s (`42928 ms`)**, `hindsight_sync_status: "synced"`, Tom verdict `contradicted` (`98%` confidence, `schema_validated: true`), Jerry impact `high` identifying **4 affected downstream decisions** (`Billing service`, `Subscription renewal`, `Mobile payment module`, `Checkout integration`) + `FICTIONAL DEMO: Payment SDK checkout dependency` (`invalid_or_unrecognized_ids: []`) |
| **Multi-Viewport Browser QA** | `1440×900`, `768×1024`, `390×844` across all 9 pages | **0 console errors**, **0 failed HTTP requests (`>= 400`)**, `0px` horizontal overflow, seamless transparent neural artwork blending verified across all 9 routes |

---

## Known Limitations

1. **No API Authentication or Rate Limiting:** FastAPI write routes (`/api/memories`, `/api/evidence`, `/api/collaboration/run`, `/api/demo/*`) currently operate without auth middleware, assuming local/trusted evaluation behind `CORS_ORIGINS`. Add authentication and rate limiting prior to public internet deployment.
2. **Band Room Delegation Context:** In a Band chat room, `@pramikaranjith/jerry` sees only Tom's delegation message rather than the original prompt. If Tom omits the `DEPENDENCIES` array in a custom run, Jerry accurately reports insufficient dependency data rather than guessing.
3. **Concurrent Demo Seeding Edge Case:** Overlapping `POST /api/demo/payment-v2-scenario` calls sent while initial Hindsight synchronization is still running before `db.commit()` can create parallel `scenario N` active records (observed in historical `scenario 7` rows in PostgreSQL).
4. **Stateless Trust Recall Completion Tracking:** Guided Journey Step 7 reflects verified browser trust queries via `localStorage` because `POST /api/memories/recall` is read-only and does not mutate PostgreSQL state.
5. **Offline Font Fallback:** External Google Fonts in CSS fall back gracefully to system sans/serif/monospace typography in offline browser environments.
