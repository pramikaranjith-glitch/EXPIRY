"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Code2,
  FastForward,
  Flag,
  Play,
  RotateCcw,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type { MemoryDetail, MemoryRecord } from "../lib/types";
import {
  DisclosureSection,
  ErrorBanner,
  PageHeader,
  StatusPill,
  SuccessBanner,
} from "../components/ui";

interface StageSpec {
  id: string;
  title: string;
  endpoint: string;
  plainSummary: string;
  whatHappens: string;
}

const STAGES: StageSpec[] = [
  {
    id: "remember",
    title: "Remember & Seed Payment API v2",
    endpoint: "POST /api/demo/seed",
    plainSummary:
      "Provision a fictional Payment API v2 claim, linked Checkout SDK dependency, and downstream services in PostgreSQL and Hindsight.",
    whatHappens:
      "Creates or locates the active Payment API v2 record and verifies all 7+ dependency edges exist.",
  },
  {
    id: "inspect",
    title: "Inspect Claim Lifespan",
    endpoint: "GET /api/memories/{id}",
    plainSummary:
      "Evaluate the active Payment API v2 memory through the Expiry Engine to check its current age, revalidation window, and validity score.",
    whatHappens:
      "Confirms stored status, validity score, source reliability, and upcoming verification horizon.",
  },
  {
    id: "challenge",
    title: "Challenge with v3 Evidence",
    endpoint: "POST /api/evidence",
    plainSummary:
      "Submit high-reliability (90%) deprecation evidence stating Payment API v2 is discontinued and Payment API v3 is now required.",
    whatHappens:
      "Evaluates the 70% threshold, marks contradiction confirmed, and records a new active v3 replacement memory.",
  },
  {
    id: "supersede",
    title: "Verify v2 → v3 Supersession",
    endpoint: "GET /api/memories/{old} & {new}",
    plainSummary:
      "Inspect both records side by side to verify v2 transitioned cleanly to 'superseded' while v3 became the active authoritative version.",
    whatHappens:
      "Preserves audit genealogy in PostgreSQL while synchronizing the updated status into Hindsight Cloud.",
  },
  {
    id: "impact",
    title: "Trace Downstream Decisions",
    endpoint: "GET /api/dependencies/impact/{id}",
    plainSummary:
      "Traverse direct and indirect dependency paths (via Payment SDK) and discover which engineering decisions drifted into 'at_risk'.",
    whatHappens:
      "Returns Billing service, Subscription renewal, Mobile payment module, and multi-hop Checkout integration.",
  },
  {
    id: "learn",
    title: "Adaptive Hindsight Learning",
    endpoint: "POST /api/learning/recalculate",
    plainSummary:
      "Query Hindsight for recent validation outcomes in 'software apis' and recalibrate how often future API claims must be re-checked.",
    whatHappens:
      "Demonstrates genuine memory plasticity: past surprises dynamically adapt the revalidation interval.",
  },
  {
    id: "recall",
    title: "Trust-Aware Retrieval",
    endpoint: "POST /api/memories/recall",
    plainSummary:
      "Ask for 'Payment API' across Hindsight and verify EXPIRY returns Payment API v3 as trusted while explicitly excluding superseded v2.",
    whatHappens:
      "Separates verified truth from stale candidates so downstream agents never cite retired versions.",
  },
  {
    id: "simulate",
    title: "Read-Only Future Simulation",
    endpoint: "POST /api/simulation",
    plainSummary:
      "Project memory validity forward to January 1, 2027 to preview future expirations without touching any stored PostgreSQL rows.",
    whatHappens:
      "Returns projected validity scores and exposed decisions with database_mutated: false.",
  },
];

export function DemoPage() {
  const [started, setStarted] = useState(false);
  const [finished, setFinished] = useState(false);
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

  async function runStage(idx: number) {
    setStarted(true);
    setFinished(false);
    setRunning(true);
    setError("");
    try {
      const res = await executeStage(idx);
      setCompleted((prev) => ({ ...prev, [idx]: res.payload }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Stage execution failed.");
    } finally {
      setRunning(false);
    }
  }

  async function handleStartDemo() {
    setActiveStage(0);
    await runStage(0);
  }

  async function handleNextStep() {
    if (activeStage >= STAGES.length - 1) {
      setFinished(true);
      return;
    }
    const nextIdx = activeStage + 1;
    setActiveStage(nextIdx);
    if (completed[nextIdx] === undefined) {
      await runStage(nextIdx);
    }
  }

  function handlePreviousStep() {
    setFinished(false);
    setActiveStage((s) => Math.max(0, s - 1));
  }

  async function handleReplay() {
    setCompleted({});
    setApiMemoryId("");
    setReplacementId("");
    setError("");
    setFinished(false);
    setActiveStage(0);
    await runStage(0);
  }

  async function handleRunAll() {
    setStarted(true);
    setFinished(false);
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
      setFinished(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Story execution halted.");
    } finally {
      setRunningAll(false);
    }
  }

  const currentResult = completed[activeStage];
  const completedCount = Object.keys(completed).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Interactive Guided Walkthrough"
        title="Demo Studio"
        subtitle="Walk through the live Payment API v2 → v3 lifecycle step by step—executing real API calls against PostgreSQL and Hindsight at every stage."
        artworkSrc="/visuals/demo-neural-cascade.png"
        artworkAlt="Organic cascading neural pathways across layered stages"
        actions={
          <>
            {!started ? (
              <button
                type="button"
                onClick={handleStartDemo}
                disabled={running || runningAll}
                className="btn btn-primary"
              >
                <Play size={18} />
                {running ? "Starting Demo…" : "Start Demo"}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleReplay}
                disabled={running || runningAll}
                className="btn"
              >
                <RotateCcw size={17} />
                Replay
              </button>
            )}
            <button
              type="button"
              onClick={handleRunAll}
              disabled={runningAll || running}
              className="btn"
            >
              <FastForward size={17} className="text-[#704553]" />
              {runningAll ? "Running All 8 Stages…" : "Auto-Run Complete 8-Stage Story"}
            </button>
          </>
        }
        tutorial={{
          title: "How Demo Studio Works",
          whatItDoes:
            "Guides you through the complete Payment API v2 → v3 scenario using real PostgreSQL mutations and live Hindsight memory integration.",
          whyItMatters:
            "Every stage produces verifiable data rather than mocked numbers—you can pause at any step to inspect what changed.",
          howToUse: [
            "Click 'Start Demo' to run Stage 1 (seed Payment API v2 and downstream links).",
            "Use 'Next Step' and 'Previous Step' to advance through all 8 stages sequentially.",
            "Click 'Finish Demo' on Stage 8 or 'Replay' to run another clean cycle.",
          ],
          whatHappensNext:
            "When finished, explore Memory Vault, Evidence Centre, or Impact Atlas to see the resulting state across the app.",
          nextStepLabel: "Explore Live Impact Atlas",
          nextStepHref: "/impact",
        }}
      />

      <ErrorBanner message={error} />

      {finished && (
        <SuccessBanner
          message={`Demo walkthrough finished (${completedCount}/8 real stages executed). Payment API v2 was superseded by v3, affected decisions were surfaced, Hindsight learning updated, and future simulation confirmed read-only.`}
        />
      )}

      {/* 8-Stage Interactive Narrative Layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[290px_minmax(0,1fr)]">
        {/* Deep Plum Stage Rail */}
        <aside className="rounded-2xl bg-[#30252d] p-4 text-[#f7f0f4] shadow-sm">
          <div className="px-3 pb-3 pt-1 text-[13px] font-semibold uppercase tracking-[0.12em] text-[#d1c3cb]">
            8 Guided Steps ({completedCount}/8)
          </div>
          <div className="space-y-1.5">
            {STAGES.map((st, idx) => {
              const isDone = completed[idx] !== undefined;
              const isActive = activeStage === idx;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => {
                    setStarted(true);
                    setActiveStage(idx);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-3 text-left text-[15px] transition ${
                    isActive
                      ? "bg-[#483540] font-semibold text-white shadow-[inset_0_0_0_1.5px_rgba(216,189,167,0.34)]"
                      : "text-[#ede4e9] hover:bg-white/10"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="font-mono-tabular text-[13px] text-[#d1c3cb]">0{idx + 1}</span>
                    <span className="truncate">{st.title}</span>
                  </span>
                  {isDone && <CheckCircle2 size={17} className="shrink-0 text-[#84ae78]" />}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Stage Story Card */}
        <div className="space-y-5">
          <section className="interactive-card p-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="eyebrow-label">
                Step {activeStage + 1} of {STAGES.length}
              </span>
              <span className="font-mono-tabular rounded-lg border border-[#d4c6bf] bg-[#faf7f4] px-3 py-1 text-[13.5px] font-medium text-[#534750]">
                {STAGES[activeStage].endpoint}
              </span>
            </div>

            <h2 className="font-serif-editorial mt-2 text-[34px] leading-tight text-[#261e25]">
              {STAGES[activeStage].title}
            </h2>
            <p className="mt-2.5 text-[17px] leading-relaxed text-[#261e25]">
              {STAGES[activeStage].plainSummary}
            </p>
            <p className="mt-2 text-[15.5px] leading-relaxed text-[#685c63]">
              <strong>What happens:</strong> {STAGES[activeStage].whatHappens}
            </p>

            {/* Clear Payment API v2 -> v3 Progression Card */}
            <div className="mt-6 rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-5">
              <div className="flex flex-wrap items-center justify-center gap-4">
                <div className="rounded-xl border-2 border-[#d4c6bf] bg-white px-5 py-3 text-center">
                  <div className="font-mono-tabular text-[15px] font-semibold">Payment API v2</div>
                  <div className="mt-1.5">
                    <StatusPill value={completed[2] || completed[3] ? "superseded" : "valid"} />
                  </div>
                </div>
                <ArrowRight size={20} className="text-[#704553]" />
                <div className="rounded-xl border-2 border-[#adc3a6] bg-[#edf4eb] px-5 py-3 text-center">
                  <div className="font-mono-tabular text-[15px] font-semibold text-[#365030]">
                    Payment API v3
                  </div>
                  <div className="mt-1.5">
                    <StatusPill value={completed[2] || completed[3] ? "current" : "pending"} />
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-4 gap-2 sm:grid-cols-8">
                {STAGES.map((st, idx) => {
                  const done = completed[idx] !== undefined;
                  const current = activeStage === idx;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setActiveStage(idx)}
                      className={`flex flex-col items-center justify-center rounded-xl border-2 py-2.5 text-center transition ${
                        current
                          ? "border-[#704553] bg-white shadow-sm"
                          : done
                          ? "border-[#adc3a6] bg-[#edf4eb]"
                          : "border-[#d4c6bf] bg-white/80"
                      }`}
                    >
                      <span className="font-mono-tabular text-[13.5px] font-semibold text-[#261e25]">
                        0{idx + 1}
                      </span>
                      <span
                        className={`mt-1 h-2.5 w-2.5 rounded-full ${
                          done ? "bg-[#4d6b45]" : current ? "bg-[#8f6728]" : "bg-[#ccc2be]"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Required Navigation Bar: Start Demo, Previous Step, Execute, Next Step, Replay, Finish Demo */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#e3d7d1] pt-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handlePreviousStep}
                  disabled={activeStage === 0 || running || runningAll}
                  className="btn"
                >
                  <ArrowLeft size={16} />
                  Previous Step
                </button>
                <button
                  type="button"
                  onClick={handleReplay}
                  disabled={running || runningAll}
                  className="btn"
                >
                  <RotateCcw size={16} />
                  Replay
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => runStage(activeStage)}
                  disabled={running || runningAll}
                  className="btn"
                >
                  <Play size={16} />
                  {running ? "Executing…" : currentResult ? "Re-run This Step" : `Run Step ${activeStage + 1}`}
                </button>

                {activeStage < STAGES.length - 1 ? (
                  <button
                    type="button"
                    onClick={handleNextStep}
                    disabled={running || runningAll}
                    className="btn btn-primary"
                  >
                    Next Step
                    <ArrowRight size={17} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setFinished(true)}
                    disabled={running || runningAll}
                    className="btn btn-primary"
                  >
                    <Flag size={16} />
                    Finish Demo
                  </button>
                )}
              </div>
            </div>

            {finished && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-4">
                <span className="text-[15.5px] font-medium text-[#261e25]">
                  Explore live results produced by this demo:
                </span>
                <div className="flex flex-wrap gap-2.5">
                  <Link href="/evidence" className="btn btn-sm">
                    Evidence Centre
                  </Link>
                  <Link href="/impact" className="btn btn-sm">
                    Impact Atlas
                  </Link>
                  <Link href="/trust" className="btn btn-primary btn-sm">
                    Trust Query <ArrowRight size={15} />
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Progressive Disclosure: Raw API Payload */}
          <DisclosureSection
            title="View Live Backend Response Payload"
            subtitle={
              currentResult
                ? `Inspect raw verified JSON returned by ${STAGES[activeStage].endpoint}`
                : "Execute the current step to inspect its raw API payload."
            }
            badge={currentResult ? "Verified JSON" : "Pending"}
            icon={<Code2 size={20} />}
          >
            {currentResult ? (
              <div className="max-h-[420px] overflow-auto rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4">
                <pre className="font-mono-tabular m-0 whitespace-pre-wrap text-[13.5px] leading-relaxed text-[#3d353d]">
                  {JSON.stringify(currentResult, null, 2)}
                </pre>
              </div>
            ) : (
              <div className="p-6 text-center text-[15px] text-[#685c63]">
                Run Step {activeStage + 1} above to inspect its raw JSON telemetry.
              </div>
            )}
          </DisclosureSection>
        </div>
      </div>
    </div>
  );
}
