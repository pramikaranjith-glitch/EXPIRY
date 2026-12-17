"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, Send, ShieldAlert } from "lucide-react";
import { expiryApi } from "../lib/api";
import type { DecisionRecord, EvidenceRecord, MemoryRecord } from "../lib/types";
import { CollaborationPanel } from "../components/collaboration-panel";
import {
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  formatDateTime,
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

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Contradiction & Supersession Engine"
        title="Evidence Centre"
        subtitle="Evaluate new evidence, detect contradictions, and supersede outdated claims across the knowledge graph."
        artworkSrc="/visuals/evidence-synapse-conflict.png"
        artworkAlt="Microscopic dual-pathway synaptic junction"
        actions={
          <button
            type="button"
            onClick={loadSampleContradiction}
            disabled={preparingDemo}
            className="btn"
          >
            {preparingDemo ? "Preparing Demo…" : "Load Payment API v2 → v3 Demo"}
          </button>
        }
      />

      <ErrorBanner message={error} />

      {/* 3-Part Horizontal Evaluation Flow (immediately usable without scrolling) */}
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[1fr_auto_1.2fr_auto_0.95fr]"
      >
        {/* 1. Existing Authoritative Claim */}
        <section className="surface-card flex flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                1. Existing Claim {selectedMemory ? `(v${selectedMemory.version})` : ""}
              </span>
              {selectedMemory && <StatusPill value={selectedMemory.status} />}
            </div>

            <div className="mt-2.5">
              <select
                aria-label="Target memory"
                className="field-select text-[12px]"
                value={memoryId}
                onChange={(e) => setMemoryId(e.target.value)}
              >
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({m.status})
                  </option>
                ))}
              </select>
            </div>

            {selectedMemory && (
              <div className="mt-3 space-y-2">
                <p className="text-[12.5px] leading-relaxed text-[#292229]">
                  {selectedMemory.content}
                </p>
                <div className="grid grid-cols-3 gap-1.5 rounded-md border border-[#ddd3cf] bg-[#faf7f4] p-2 text-[10.5px]">
                  <div>
                    <span className="block text-[#8b8085]">Subject</span>
                    <span className="font-medium text-[#292229]">{selectedMemory.subject || "—"}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b8085]">Predicate</span>
                    <span className="font-medium text-[#292229]">{selectedMemory.predicate || "—"}</span>
                  </div>
                  <div>
                    <span className="block text-[#8b8085]">Value</span>
                    <span className="font-mono-tabular font-semibold text-[#704553]">
                      {selectedMemory.value || "—"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {selectedMemory && (
            <div className="mt-3 border-t border-[#ddd3cf] pt-2 text-[11px] text-[#8b8085]">
              Validity {selectedMemory.validity_score}% · Reliability{" "}
              {selectedMemory.source_reliability}%
            </div>
          )}
        </section>

        <div className="hidden items-center justify-center text-[#ad8793] lg:flex">
          <ArrowRight size={18} />
        </div>

        {/* 2. Incoming Evidence */}
        <section className="surface-card flex flex-col justify-between p-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#704553]">
                2. Incoming Evidence
              </span>
              <span className="font-mono-tabular text-[11px] font-medium text-[#62575e]">
                {reliability >= 70 ? "≥ 70% threshold met" : "< 70% threshold"}
              </span>
            </div>

            <textarea
              className="field-textarea !min-h-[78px]"
              placeholder="State the observation or replacement claim (e.g. Payment API v2 discontinued; v3 required)…"
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="field-label">Source</label>
                <input
                  className="field-input !h-8"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Replacement Value</label>
                <input
                  className="field-input !h-8"
                  value={replacementValue}
                  onChange={(e) => setReplacementValue(e.target.value)}
                  placeholder="e.g. v3"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#62575e]">Source Reliability</span>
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
                className="w-full accent-[#704553]"
              />
            </div>
          </div>

            <button
              type="submit"
              disabled={submitting || !memoryId || !content.trim()}
              className="btn btn-primary mt-3 w-full"
            >
              <Send size={15} />
              {submitting ? "Evaluating Evidence…" : "Evaluate & Submit Evidence"}
            </button>
        </section>

        <div className="hidden items-center justify-center text-[#ad8793] lg:flex">
          <ArrowRight size={18} />
        </div>

        {/* 3. Evaluation Outcome */}
        <section className="surface-card flex flex-col justify-between p-4">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                3. Evaluation
              </span>
              {result && <StatusPill value={result.contradiction_assessment} />}
            </div>

            {!result ? (
              <div className="mt-4 rounded-lg border border-dashed border-[#ddd3cf] bg-[#faf7f4] p-4 text-center text-[12px] text-[#8b8085]">
                Submit incoming evidence to run deterministic contradiction assessment and threshold
                checks.
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                <div className="flex items-start gap-2">
                  {result.contradiction_assessment === "confirmed" ? (
                    <AlertTriangle size={16} className="mt-0.5 shrink-0 text-[#a64f52]" />
                  ) : (
                    <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#627e58]" />
                  )}
                  <div className="text-[12.5px] font-semibold text-[#292229]">
                    {result.contradiction_assessment === "confirmed"
                      ? "Contradiction Detected"
                      : result.contradiction_assessment === "insufficient"
                      ? "Insufficient Reliability"
                      : result.contradiction_assessment === "supporting"
                      ? "Supporting Evidence"
                      : "Possible Conflict"}
                  </div>
                </div>
                <p className="text-[12px] leading-relaxed text-[#62575e]">
                  {result.assessment_explanation || result.message}
                </p>
                <div className="grid grid-cols-2 gap-2 rounded-md border border-[#ddd3cf] bg-[#faf7f4] p-2.5 text-[11px]">
                  <div>
                    <span className="block text-[#8b8085]">Reliability</span>
                    <span className="font-mono-tabular font-semibold">{result.reliability}%</span>
                  </div>
                  <div>
                    <span className="block text-[#8b8085]">Hindsight Sync</span>
                    <span className="font-mono-tabular font-semibold">
                      {result.hindsight_sync || "—"}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {replacementMemory && (
            <Link
              href={`/vault?memory=${encodeURIComponent(replacementMemory.id)}`}
              className="mt-3 inline-flex items-center justify-between rounded-md border border-[#dacbd9] bg-[#f5eff5] px-3 py-2 text-[11.5px] font-medium text-[#704553] hover:bg-[#ede2ed]"
            >
              <span>
                Action: v{selectedMemory?.version} → v{replacementMemory.version} (
                {replacementMemory.value || "active"})
              </span>
              <ArrowRight size={13} />
            </Link>
          )}
        </section>
      </form>

      {/* Bottom 2-Column Split: Version Transition + Affected Decisions + History */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.35fr_1fr]">
        <section className="surface-card overflow-hidden">
          <SectionHead
            title="Version Transition & Evidence History"
            subtitle="Supersession transformation and submitted observations"
          />
          <div className="border-b border-[#ddd3cf] bg-[#faf7f4] p-4">
            <div className="flex flex-wrap items-center justify-center gap-3">
              <div className="rounded-lg border border-[#ddd3cf] bg-white px-4 py-2.5 text-center">
                <div className="font-mono-tabular text-[12px] font-semibold">
                  v{selectedMemory?.version || 1} ({selectedMemory?.value || "initial"})
                </div>
                <div className="mt-1">
                  <StatusPill value={selectedMemory?.status || "valid"} />
                </div>
              </div>
              <span className="h-[2px] w-10 bg-[#ad8793]" />
              <div
                className={`rounded-lg border px-4 py-2.5 text-center ${
                  replacementMemory
                    ? "border-[#c6d6c0] bg-[#eef4ec]"
                    : "border-dashed border-[#ddd3cf] bg-white/70"
                }`}
              >
                <div className="font-mono-tabular text-[12px] font-semibold">
                  {replacementMemory
                    ? `v${replacementMemory.version} (${replacementMemory.value || "replacement"})`
                    : "Awaiting replacement"}
                </div>
                <div className="mt-1">
                  <StatusPill value={replacementMemory ? replacementMemory.status : "unverified"} />
                </div>
              </div>
            </div>
          </div>

          <div className="max-h-56 divide-y divide-[#ddd3cf] overflow-y-auto">
            {history.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#8b8085]">
                No evidence observations recorded yet.
              </div>
            ) : (
              history.slice(0, 8).map((ev) => (
                <div key={ev.id} className="px-4 py-2.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill value={ev.contradiction_assessment} />
                    <span className="font-mono-tabular text-[10.5px] text-[#8b8085]">
                      {ev.reliability}% · {formatDateTime(ev.observation_at)}
                    </span>
                  </div>
                  <div className="mt-1 text-[#292229]">{ev.content}</div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="surface-card overflow-hidden">
          <SectionHead
            title={`Affected Decisions (${affectedDecisions.length})`}
            subtitle="Downstream decisions linked to the selected claim"
            right={
              <Link href="/impact" className="text-[11px] font-medium text-[#704553] hover:underline">
                View Impact Atlas
              </Link>
            }
          />
          <div className="divide-y divide-[#ddd3cf]">
            {affectedDecisions.length === 0 ? (
              <div className="p-8 text-center text-[12px] text-[#8b8085]">
                No downstream decisions linked to this memory.
              </div>
            ) : (
              affectedDecisions.map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="flex items-center gap-2">
                    <ShieldAlert size={14} className="text-[#b58a49]" />
                    <span className="text-[12.5px] font-medium text-[#292229]">{d.title}</span>
                  </div>
                  <StatusPill value={d.status} />
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Optional Band.ai Tom & Jerry Multi-Agent Collaboration */}
      {memoryId && (
        <CollaborationPanel
          memoryId={memoryId}
          evidenceId={result?.id || null}
          evidenceContent={content.trim() || null}
          memories={memories}
          decisions={decisions}
        />
      )}
    </div>
  );
}
