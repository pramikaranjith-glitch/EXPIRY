"use client";

import React, { useState } from "react";
import { ArrowRight, CheckCircle2, FastForward, Play, RotateCcw } from "lucide-react";
import { expiryApi } from "../lib/api";
import type { MemoryDetail, MemoryRecord } from "../lib/types";
import { ErrorBanner, PageHeader, SectionHead, StatusPill } from "../components/ui";

interface StageSpec {
  id: string;
  title: string;
  endpoint: string;
  summary: string;
}

const STAGES: StageSpec[] = [
  {
    id: "remember",
    title: "Remember & Seed",
    endpoint: "POST /api/demo/seed",
    summary:
      "Seed fictional Payment API v2, Checkout SDK config, Scholarship, Store memories, 6 decisions, and 7 verified dependency edges.",
  },
  {
    id: "inspect",
    title: "Inspect Lifespan",
    endpoint: "GET /api/memories/{id}",
    summary:
      "Evaluate the active Payment API claim through the Expiry Engine to inspect age, interval, reliability, and score.",
  },
  {
    id: "challenge",
    title: "Challenge Claim",
    endpoint: "POST /api/evidence",
    summary:
      "Submit high-reliability (90%) replacement evidence stating Payment API v2 is discontinued and v3 is required.",
  },
  {
    id: "supersede",
    title: "Verify Supersession",
    endpoint: "GET /api/memories/{old} & {new}",
    summary:
      "Confirm the initial claim transitions to superseded while a verified v2 (v3) replacement becomes active in PostgreSQL and Hindsight.",
  },
  {
    id: "impact",
    title: "Trace Impact",
    endpoint: "GET /api/dependencies/impact/{id}",
    summary:
      "Traverse direct and indirect dependency paths across Payment SDK and flag affected downstream engineering decisions at_risk.",
  },
  {
    id: "learn",
    title: "Adaptive Learning",
    endpoint: "POST /api/learning/recalculate",
    summary:
      "Recall actual validation/contradiction experiences from Hindsight for 'software apis' and recalibrate the verification interval.",
  },
  {
    id: "recall",
    title: "Trusted Recall",
    endpoint: "POST /api/memories/recall",
    summary:
      "Query Hindsight for 'Payment API' and reconcile against PostgreSQL so superseded v2 is excluded while v3 is returned as trusted.",
  },
  {
    id: "simulate",
    title: "Future Simulation",
    endpoint: "POST /api/simulation",
    summary:
      "Project memory validity and decision exposure to Jan 1, 2027 without mutating PostgreSQL (database_mutated: false).",
  },
];

export function DemoPage() {
  const [activeStage, setActiveStage] = useState(0);
  const [completed, setCompleted] = useState<Record<number, unknown>>({});
  const [apiMemoryId, setApiMemoryId] = useState<string>("");
  const [replacementId, setReplacementId] = useState<string>("");
  const [running, setRunning] = useState(false);
  const [runningAll, setRunningAll] = useState(false);
  const [error, setError] = useState("");

  async function resolveApiMemoryIds(): Promise<{ oldId: string; newId: string }> {
    const listRes = await expiryApi.memories(200);
    const all: MemoryRecord[] = listRes.items || [];
    const apiCandidates = all.filter((m) => m.title.includes("Payment API v2 supported"));
    const active = apiCandidates.find((m) => m.status !== "superseded");
    const chosen = active || apiCandidates[apiCandidates.length - 1];
    const oldId = chosen?.id || "";
    const newId = chosen?.superseded_by || "";
    if (oldId) setApiMemoryId(oldId);
    if (newId) setReplacementId(newId);
    return { oldId, newId };
  }

  async function executeStage(idx: number, ctx?: { oldId?: string; newId?: string }) {
    let oldId = ctx?.oldId || apiMemoryId;
    let newId = ctx?.newId || replacementId;

    if (idx === 0) {
      const seedRes = await expiryApi.seedDemo();
      const resolved = await resolveApiMemoryIds();
      oldId = resolved.oldId || seedRes.memory_ids?.[0] || "";
      newId = resolved.newId;
      return { payload: seedRes, oldId, newId };
    }

    if (!oldId) {
      const resolved = await resolveApiMemoryIds();
      oldId = resolved.oldId;
      newId = resolved.newId;
    }
    if (!oldId) {
      throw new Error("No Payment API demo memory found. Run Stage 1 first.");
    }

    if (idx === 1) {
      const detail: MemoryDetail = await expiryApi.memoryDetail(oldId);
      return { payload: detail, oldId, newId };
    }

    if (idx === 2) {
      const ev = await expiryApi.submitEvidence({
        memory_id: oldId,
        content: "Fictional Payment API v2 has been discontinued and Payment API v3 is required.",
        source: "fictional demo",
        reliability: 90,
        evidence_type: "deprecation",
        replacement_value: "v3",
        replacement_content: "Fictional scenario: Payment API v3 is required.",
      });
      if (ev.replacement_memory_id) {
        newId = ev.replacement_memory_id;
        setReplacementId(ev.replacement_memory_id);
      }
      return { payload: ev, oldId, newId };
    }

    if (idx === 3) {
      const oldMem = await expiryApi.memoryDetail(oldId);
      const repId = newId || oldMem.superseded_by || "";
      const newMem = repId ? await expiryApi.memoryDetail(repId) : null;
      return {
        payload: {
          previous_claim: {
            id: oldMem.id,
            title: oldMem.title,
            value: oldMem.value,
            status: oldMem.status,
            version: oldMem.version,
            superseded_by: oldMem.superseded_by,
          },
          replacement_claim: newMem
            ? {
                id: newMem.id,
                title: newMem.title,
                value: newMem.value,
                status: newMem.status,
                version: newMem.version,
                sync_status: newMem.sync_status,
              }
            : null,
        },
        oldId,
        newId: repId,
      };
    }

    if (idx === 4) {
      const [impactRes, decisionsRes] = await Promise.all([
        expiryApi.impact(oldId),
        expiryApi.decisions(),
      ]);
      const affectedSet = new Set(impactRes.affected || []);
      const affectedDecisions = (decisionsRes.items || []).filter((d) => affectedSet.has(d.id));
      return {
        payload: {
          ...impactRes,
          affected_decision_records: affectedDecisions.map((d) => ({
            id: d.id,
            title: d.title,
            status: d.status,
          })),
        },
        oldId,
        newId,
      };
    }

    if (idx === 5) {
      const learnRes = await expiryApi.recalculateLearning("software apis");
      return { payload: learnRes, oldId, newId };
    }

    if (idx === 6) {
      const recallRes = await expiryApi.recall("Payment API", 20);
      return { payload: recallRes, oldId, newId };
    }

    const simRes = await expiryApi.simulate("2027-01-01T00:00:00Z");
    return { payload: simRes, oldId, newId };
  }

  async function handleRunCurrent() {
    setRunning(true);
    setError("");
    try {
      const res = await executeStage(activeStage);
      setCompleted((prev) => ({ ...prev, [activeStage]: res.payload }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Stage execution failed.");
    } finally {
      setRunning(false);
    }
  }

  async function handleRunAll() {
    setRunningAll(true);
    setError("");
    let ctx: { oldId?: string; newId?: string } = {};
    try {
      for (let i = 0; i < STAGES.length; i++) {
        setActiveStage(i);
        const res = await executeStage(i, ctx);
        ctx = { oldId: res.oldId, newId: res.newId };
        setCompleted((prev) => ({ ...prev, [i]: res.payload }));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Story execution halted.");
    } finally {
      setRunningAll(false);
    }
  }

  const currentResult = completed[activeStage];

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="End-to-End Live Verification"
        title="Demo Studio"
        subtitle="Execute the complete EXPIRY lifecycle from ingestion to contradiction, dependency cascade, Hindsight learning, and future simulation."
        artworkSrc="/visuals/demo-neural-cascade.png"
        artworkAlt="Propagating neural cascade across layered knowledge nodes"
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCompleted({});
                setError("");
                setActiveStage(0);
              }}
              className="btn"
            >
              <RotateCcw size={14} />
              Clear Log
            </button>
            <button
              type="button"
              onClick={handleRunAll}
              disabled={runningAll || running}
              className="btn btn-primary"
            >
              <FastForward size={14} />
              {runningAll ? "Running Story…" : "Run Complete 8-Stage Story"}
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[228px_minmax(0,1fr)_370px]">
        {/* Dark Plum 8-Stage Rail */}
        <aside className="rounded-xl bg-[#30252d] p-2.5 text-[#f5eef2] shadow-sm">
          <div className="px-2.5 pb-2 pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#bbaeb5]">
            8 Narrative Stages
          </div>
          <div className="space-y-1">
            {STAGES.map((st, idx) => {
              const isDone = completed[idx] !== undefined;
              const isActive = activeStage === idx;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setActiveStage(idx)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[12px] transition ${
                    isActive
                      ? "bg-[#483540] font-medium text-white shadow-[inset_0_0_0_1px_rgba(216,189,167,0.22)]"
                      : "text-[#dfd5db] hover:bg-white/5"
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="font-mono-tabular text-[10.5px] text-[#c2b3bc]">
                      0{idx + 1}
                    </span>
                    <span>{st.title}</span>
                  </span>
                  {isDone && <CheckCircle2 size={14} className="shrink-0 text-[#84ae78]" />}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Center Narrative Workspace */}
        <section className="surface-card flex flex-col justify-between p-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow-label">Stage {activeStage + 1} of 8</span>
              <span className="font-mono-tabular rounded border border-[#ddd3cf] bg-[#faf7f4] px-2 py-0.5 text-[11px] text-[#62575e]">
                {STAGES[activeStage].endpoint}
              </span>
            </div>
            <h2 className="font-serif-editorial mt-1.5 text-[28px] font-medium text-[#292229]">
              {STAGES[activeStage].title}
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-[#62575e]">
              {STAGES[activeStage].summary}
            </p>

            {/* Visual Stage Transformation Preview */}
            <div className="mt-5 rounded-xl border border-[#ddd3cf] bg-[#faf7f4] p-4">
              <div className="flex flex-wrap items-center justify-center gap-3">
                <div className="rounded-lg border border-[#ddd3cf] bg-white px-4 py-2 text-center">
                  <div className="font-mono-tabular text-[12px] font-semibold">
                    Payment API v2
                  </div>
                  <div className="mt-1">
                    <StatusPill
                      value={completed[2] || completed[3] ? "superseded" : "valid"}
                    />
                  </div>
                </div>
                <ArrowRight size={16} className="text-[#ad8793]" />
                <div className="rounded-lg border border-[#c6d6c0] bg-[#eef4ec] px-4 py-2 text-center">
                  <div className="font-mono-tabular text-[12px] font-semibold text-[#3f5838]">
                    Payment API v3
                  </div>
                  <div className="mt-1">
                    <StatusPill value={completed[2] || completed[3] ? "current" : "pending"} />
                  </div>
                </div>
              </div>

              {/* Clean non-overlapping 8-step completion strip */}
              <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-8">
                {STAGES.map((st, idx) => {
                  const done = completed[idx] !== undefined;
                  const current = activeStage === idx;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setActiveStage(idx)}
                      className={`flex flex-col items-center justify-center rounded-lg border py-2 text-center transition ${
                        current
                          ? "border-[#704553] bg-white shadow-sm"
                          : done
                          ? "border-[#c6d6c0] bg-[#eef4ec]"
                          : "border-[#ddd3cf] bg-white/75"
                      }`}
                    >
                      <span className="font-mono-tabular text-[11px] font-semibold text-[#292229]">
                        0{idx + 1}
                      </span>
                      <span
                        className={`mt-1 h-2 w-2 rounded-full ${
                          done ? "bg-[#627e58]" : current ? "bg-[#b58a49]" : "bg-[#ccc2be]"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#ddd3cf] pt-4">
            <span className="font-mono-tabular text-[11px] text-[#8b8085]">
              {apiMemoryId ? `Demo ID: ${apiMemoryId.slice(0, 8)}` : "Ready to execute"}
            </span>
            <div className="flex gap-2">
              {activeStage < STAGES.length - 1 && (
                <button
                  type="button"
                  onClick={() => setActiveStage((s) => Math.min(STAGES.length - 1, s + 1))}
                  className="btn"
                >
                  Next Stage →
                </button>
              )}
              <button
                type="button"
                onClick={handleRunCurrent}
                disabled={running || runningAll}
                className="btn btn-primary"
              >
                <Play size={13} />
                {running ? "Running…" : `Run Stage ${activeStage + 1}`}
              </button>
            </div>
          </div>
        </section>

        {/* Expandable Live Telemetry JSON Inspector */}
        <aside className="surface-card flex flex-col overflow-hidden">
          <SectionHead
            title="Live Backend Response"
            subtitle={currentResult ? "Verified JSON payload" : "Awaiting execution"}
          />
          <div className="p-4">
            {currentResult ? (
              <details open className="group">
                <summary className="cursor-pointer select-none rounded-md border border-[#ddd3cf] bg-[#faf7f4] px-3 py-2 text-[13px] font-medium text-[#292229]">
                  Stage {activeStage + 1} API Payload (click to collapse/expand)
                </summary>
                <div className="mt-2 max-h-[420px] overflow-auto rounded-lg border border-[#ddd3cf] bg-[#faf7f4] p-3.5">
                  <pre className="font-mono-tabular m-0 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#3d353d]">
                    {JSON.stringify(currentResult, null, 2)}
                  </pre>
                </div>
              </details>
            ) : (
              <div className="py-12 text-center text-[14px] text-[#6f646b]">
                Run Stage {activeStage + 1} or &ldquo;Run Complete 8-Stage Story&rdquo; to inspect
                real JSON telemetry.
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
