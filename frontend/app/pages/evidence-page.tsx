"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  FileText,
  FlaskConical,
  Send,
  ShieldAlert,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type { DecisionRecord, EvidenceRecord, MemoryRecord } from "../lib/types";
import { CollaborationPanel } from "../components/collaboration-panel";
import {
  DisclosureSection,
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  formatDateTime,
  formatMemoryTitle,
} from "../components/ui";

export function EvidencePage() {
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [history, setHistory] = useState<EvidenceRecord[]>([]);
  const [memoryId, setMemoryId] = useState("");
  const [content, setContent] = useState("");
  const [source, setSource] = useState("Official API Changelog");
  const [reliability, setReliability] = useState(90);
  const [replacementValue, setReplacementValue] = useState("");
  const [affectedIds, setAffectedIds] = useState<string[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [preparingDemo, setPreparingDemo] = useState(false);
  const [result, setResult] = useState<EvidenceRecord | null>(null);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [mems, evs, decs] = await Promise.all([
        expiryApi.memories(200),
        expiryApi.evidenceList(),
        expiryApi.decisions(),
      ]);
      const list = mems.items || [];
      setMemories(list);
      setHistory((evs.items || []).slice().reverse());
      setDecisions(decs.items || []);
      setMemoryId((prev) => prev || list.find((m) => m.status === "valid")?.id || list[0]?.id || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load evidence records.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([expiryApi.memories(200), expiryApi.evidenceList(), expiryApi.decisions()])
      .then(([mems, evs, decs]) => {
        if (!active) return;
        const list = mems.items || [];
        setMemories(list);
        setHistory((evs.items || []).slice().reverse());
        setDecisions(decs.items || []);
        setMemoryId((prev) => prev || list.find((m) => m.status === "valid")?.id || list[0]?.id || "");
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load evidence records.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!memoryId) return;
    let active = true;
    expiryApi
      .impact(memoryId)
      .then((res) => {
        if (active) setAffectedIds(res.affected || []);
      })
      .catch(() => {
        if (active) setAffectedIds([]);
      });
    return () => {
      active = false;
    };
  }, [memoryId]);

  const selectedMemory = useMemo(
    () => memories.find((m) => m.id === memoryId) || null,
    [memories, memoryId]
  );

  const replacementMemory = useMemo(() => {
    const repId = result?.replacement_memory_id || selectedMemory?.superseded_by;
    return repId ? memories.find((m) => m.id === repId) || null : null;
  }, [memories, result, selectedMemory]);

  const affectedDecisions = useMemo(() => {
    const ids = new Set(result?.affected_decisions?.length ? result.affected_decisions : affectedIds);
    return decisions.filter((d) => ids.has(d.id));
  }, [decisions, result, affectedIds]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!memoryId || !content.trim()) return;
    setSubmitting(true);
    setError("");
    setResult(null);
    try {
      const res = await expiryApi.submitEvidence({
        memory_id: memoryId,
        content: content.trim(),
        source: source.trim() || null,
        reliability,
        evidence_type: "deprecation",
        replacement_value: replacementValue.trim() || null,
        replacement_content: replacementValue.trim() ? content.trim() : null,
      });
      setResult(res);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Evidence submission failed.");
    } finally {
      setSubmitting(false);
    }
  }

  async function loadSampleContradiction() {
    setPreparingDemo(true);
    setError("");
    setResult(null);
    try {
      const scenario = await expiryApi.preparePaymentV2Scenario();
      await loadData();
      setMemoryId(scenario.memory_id);
      setContent("Fictional Payment API v2 has been discontinued and Payment API v3 is required.");
      setSource("Official API Changelog");
      setReliability(90);
      setReplacementValue("v3");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to prepare Payment API v2 demo scenario.");
    } finally {
      setPreparingDemo(false);
    }
  }

  const workflowStages = [
    { label: "Select memory", done: Boolean(memoryId) },
    { label: "Add evidence", done: Boolean(content.trim()) },
    { label: "Evaluate contradiction", done: Boolean(result) },
    { label: "Review results", done: Boolean(result) },
    { label: "Run collaborative analysis", done: false },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Contradiction & Supersession Laboratory"
        title="Evidence Centre"
        subtitle="New observations can invalidate older knowledge. Test incoming evidence against an active claim, verify whether a contradiction occurred, and review affected systems with Tom & Jerry."
        artworkSrc="/visuals/evidence-synapse-conflict.png"
        artworkAlt="Organic opposing synaptic pathways meeting across a translucent membrane"
        actions={
          <button
            type="button"
            onClick={loadSampleContradiction}
            disabled={preparingDemo}
            className="btn btn-primary"
          >
            <FlaskConical size={18} />
            {preparingDemo ? "Preparing Demo…" : "Load Payment API v2 → v3 Demo"}
          </button>
        }
        tutorial={{
          title: "How Evidence Evaluation Works",
          whatItDoes:
            "Compares new evidence against an existing claim using deterministic source reliability thresholds (≥ 70%) before superseding outdated knowledge.",
          whyItMatters:
            "Prevents untrusted rumors from overwriting verified facts while automatically retiring claims disproven by authoritative changelogs.",
          howToUse: [
            "Pick an existing memory claim (or click 'Load Payment API v2 → v3 Demo').",
            "Enter the new observation, set its source reliability, and optionally enter a replacement value.",
            "Click 'Evaluate & Submit Evidence', then run Tom & Jerry's Band.ai review below.",
          ],
          whatHappensNext:
            "Confirmed contradictions supersede the old claim, activate the replacement version, and flag dependent decisions for review.",
          nextStepLabel: "Continue to Impact Atlas",
          nextStepHref: "/impact",
        }}
      />

      {/* Guided 5-Stage Progress Strip */}
      <nav
        aria-label="Evidence workflow steps"
        className="surface-card grid grid-cols-2 gap-2.5 p-4 md:grid-cols-5"
      >
        {workflowStages.map((st, idx) => (
          <div
            key={st.label}
            className={`flex items-center gap-2.5 rounded-lg border-2 px-3.5 py-2.5 ${
              st.done
                ? "border-[#adc3a6] bg-[#edf4eb] text-[#365030]"
                : "border-[#d4c6bf] bg-[#faf7f4] text-[#534750]"
            }`}
          >
            <span className="font-mono-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white text-[13px] font-semibold text-[#704553]">
              {idx + 1}
            </span>
            <span className="text-[14px] font-semibold leading-snug">{st.label}</span>
          </div>
        ))}
      </nav>

      <ErrorBanner message={error} />

      {/* Guided 3-Column Evaluation Flow */}
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[1fr_1.25fr_1fr]"
      >
        {/* Step 1: Select Existing Claim */}
        <section className="interactive-card flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow-label">
                Step 1 · Existing Claim {selectedMemory ? `(Rev ${selectedMemory.version})` : ""}
              </span>
              {selectedMemory && <StatusPill value={selectedMemory.status} />}
            </div>

            <div className="mt-4">
              <label className="field-label" htmlFor="evidence-memory-select">
                Choose memory to test
              </label>
              <select
                id="evidence-memory-select"
                className="field-select"
                value={memoryId}
                onChange={(e) => setMemoryId(e.target.value)}
              >
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {formatMemoryTitle(m.title)} (Rev {m.version}
                    {m.value ? ` · Claim: ${m.value}` : ""} · {m.status})
                  </option>
                ))}
              </select>
            </div>

            {selectedMemory && (
              <div className="mt-4 space-y-3">
                <p className="text-[16px] leading-relaxed text-[#261e25]">
                  {selectedMemory.content}
                </p>
                <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-3 text-[13.5px]">
                  <div>
                    <span className="block text-[#685c63]">Subject</span>
                    <span className="font-semibold text-[#261e25]">
                      {selectedMemory.subject || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#685c63]">Predicate</span>
                    <span className="font-semibold text-[#261e25]">
                      {selectedMemory.predicate || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#685c63]">Value</span>
                    <span className="font-mono-tabular font-semibold text-[#704553]">
                      {selectedMemory.value || "—"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {selectedMemory && (
            <div className="mt-4 border-t border-[#d4c6bf] pt-3 text-[14px] font-medium text-[#685c63]">
              Validity {selectedMemory.validity_score}% · Reliability{" "}
              {selectedMemory.source_reliability}%
            </div>
          )}
        </section>

        {/* Steps 2 & 3: Add Evidence & Evaluate */}
        <section className="interactive-card flex flex-col justify-between p-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow-label">Steps 2 &amp; 3 · Incoming Evidence</span>
              <span className="font-mono-tabular text-[13.5px] font-semibold text-[#534750]">
                {reliability >= 70 ? "≥ 70% threshold met" : "< 70% threshold"}
              </span>
            </div>

            <div>
              <label className="field-label" htmlFor="evidence-content">
                New observation or contradiction *
              </label>
              <textarea
                id="evidence-content"
                className="field-textarea !min-h-[104px]"
                placeholder="State the observation or replacement claim (e.g. Payment API v2 discontinued; v3 required)…"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="field-label">Source</label>
                <input
                  className="field-input"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Replacement Value</label>
                <input
                  className="field-input"
                  value={replacementValue}
                  onChange={(e) => setReplacementValue(e.target.value)}
                  placeholder="e.g. v3"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[14.5px]">
                <span className="font-semibold text-[#534750]">Source Reliability</span>
                <span className="font-mono-tabular font-semibold text-[#704553]">
                  {reliability}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={reliability}
                onChange={(e) => setReliability(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#704553]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !memoryId || !content.trim()}
            className="btn btn-primary mt-5 w-full"
          >
            <Send size={17} />
            {submitting ? "Evaluating Evidence…" : "Evaluate & Submit Evidence"}
          </button>
        </section>

        {/* Step 4: Review Results */}
        <section className="interactive-card flex flex-col justify-between p-6">
          <div>
            <div className="flex items-center justify-between gap-2">
              <span className="eyebrow-label">Step 4 · Review Results</span>
              {result && <StatusPill value={result.contradiction_assessment} />}
            </div>

            {!result ? (
              <div className="mt-4 rounded-xl border-2 border-dashed border-[#d4c6bf] bg-[#faf7f4] p-6 text-center text-[15.5px] leading-relaxed text-[#685c63]">
                Submit incoming evidence to check whether it contradicts the selected claim and
                triggers version supersession.
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <div className="flex items-start gap-2.5">
                  {result.contradiction_assessment === "confirmed" ? (
                    <AlertTriangle size={20} className="mt-0.5 shrink-0 text-[#923c40]" />
                  ) : (
                    <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-[#4d6b45]" />
                  )}
                  <div className="text-[19px] font-semibold text-[#261e25]">
                    {result.contradiction_assessment === "confirmed"
                      ? "Contradiction Confirmed"
                      : result.contradiction_assessment === "insufficient"
                      ? "Insufficient Source Reliability"
                      : result.contradiction_assessment === "supporting"
                      ? "Supporting Evidence"
                      : "Possible Conflict"}
                  </div>
                </div>
                <p className="text-[16px] leading-relaxed text-[#534750]">
                  {result.assessment_explanation || result.message}
                </p>
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-3.5 text-[14px]">
                  <div>
                    <span className="block text-[#685c63]">Reliability</span>
                    <span className="font-mono-tabular text-[16px] font-semibold">
                      {result.reliability}%
                    </span>
                  </div>
                  <div>
                    <span className="block text-[#685c63]">Hindsight Sync</span>
                    <span className="font-mono-tabular text-[16px] font-semibold">
                      {result.hindsight_sync || "—"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="mt-5 space-y-2.5">
            {replacementMemory && (
              <Link
                href={`/vault?memory=${encodeURIComponent(replacementMemory.id)}`}
                className="flex items-center justify-between rounded-xl border-2 border-[#cbb3cb] bg-[#f3ebf4] px-4 py-2.5 text-[14.5px] font-semibold text-[#704553] hover:bg-[#eadce9]"
              >
                <span>
                  Revision updated: Rev {selectedMemory?.version} → Rev {replacementMemory.version} (Claim:{" "}
                  {replacementMemory.value || "active"})
                </span>
                <ArrowRight size={16} />
              </Link>
            )}
            {result && (
              <a href="#collaboration" className="btn btn-primary btn-sm w-full">
                <Bot size={16} />
                Continue to Step 5: Collaborative Analysis
              </a>
            )}
          </div>
        </section>
      </form>

      {/* Version Transition & Affected Downstream Decisions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="surface-card overflow-hidden">
          <SectionHead
            title="Version Transition"
            subtitle="Clear old-versus-new lineage for the selected memory"
          />
          <div className="flex flex-wrap items-center justify-center gap-4 p-6">
            <div className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] px-6 py-4 text-center">
              <div className="font-mono-tabular text-[16px] font-semibold text-[#261e25]">
                Rev {selectedMemory?.version || 1} · Claim: {selectedMemory?.value || "initial"}
              </div>
              <div className="mt-2">
                <StatusPill value={selectedMemory?.status || "valid"} />
              </div>
            </div>
            <ArrowRight size={22} className="text-[#704553]" />
            <div
              className={`rounded-xl border-2 px-6 py-4 text-center ${
                replacementMemory
                  ? "border-[#adc3a6] bg-[#edf4eb]"
                  : "border-dashed border-[#d4c6bf] bg-[#faf7f4]"
              }`}
            >
              <div className="font-mono-tabular text-[16px] font-semibold text-[#261e25]">
                {replacementMemory
                  ? `Rev ${replacementMemory.version} · Claim: ${replacementMemory.value || "replacement"}`
                  : "Awaiting replacement"}
              </div>
              <div className="mt-2">
                <StatusPill value={replacementMemory ? replacementMemory.status : "unverified"} />
              </div>
            </div>
          </div>
        </section>

        <section className="surface-card overflow-hidden">
          <SectionHead
            title={`Affected Decisions (${affectedDecisions.length})`}
            subtitle="Downstream systems impacted by changes to this claim"
            right={
              <Link href="/impact" className="text-[14.5px] font-semibold text-[#704553] hover:underline">
                Review Impact →
              </Link>
            }
          />
          <div className="divide-y divide-[#d4c6bf]">
            {affectedDecisions.length === 0 ? (
              <div className="p-8 text-center text-[15.5px] text-[#685c63]">
                No downstream decisions linked to this memory.
              </div>
            ) : (
              affectedDecisions.map((d) => (
                <div key={d.id} className="flex items-center justify-between gap-3 px-6 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <ShieldAlert size={18} className="text-[#8f6728]" />
                    <span className="text-[16px] font-semibold text-[#261e25]">{d.title}</span>
                  </div>
                  <StatusPill value={d.status} />
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Step 5: Live Band.ai Tom & Jerry Multi-Agent Collaboration */}
      {memoryId && (
        <CollaborationPanel
          memoryId={memoryId}
          evidenceId={result?.id || null}
          evidenceContent={content.trim() || null}
          memories={memories}
          decisions={decisions}
        />
      )}

      {/* Progressive Disclosure: Raw Evidence History */}
      <DisclosureSection
        title="View Raw Evidence History"
        subtitle="Inspect previously submitted evidence records, reliability ratings, and timestamps."
        badge={`${history.length} records`}
        icon={<FileText size={20} />}
      >
        <div className="max-h-72 divide-y divide-[#d4c6bf] overflow-y-auto rounded-xl border border-[#d4c6bf] bg-[#fffcfa]">
          {history.length === 0 ? (
            <div className="p-8 text-center text-[15.5px] text-[#685c63]">
              No evidence observations recorded yet.
            </div>
          ) : (
            history.slice(0, 12).map((ev) => (
              <div key={ev.id} className="px-5 py-4 text-[15.5px]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusPill value={ev.contradiction_assessment} />
                  <span className="font-mono-tabular text-[13.5px] text-[#685c63]">
                    {ev.reliability}% reliability · {formatDateTime(ev.observation_at)}
                  </span>
                </div>
                <p className="mt-2 text-[#261e25]">{ev.content}</p>
              </div>
            ))
          )}
        </div>
      </DisclosureSection>
    </div>
  );
}
