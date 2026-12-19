"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, FileText, FlaskConical, Send } from "lucide-react";
import { expiryApi } from "../lib/api";
import type { DecisionRecord, EvidenceRecord, MemoryRecord } from "../lib/types";
import { CollaborationPanel } from "../components/collaboration-panel";
import {
  DataTable,
  DemoBadge,
  DiffViewer,
  DisclosureSection,
  EmptyState,
  ErrorBanner,
  FormField,
  MetricStrip,
  PageHeader,
  SectionHead,
  StatusBadge,
  formatDateTime,
  formatMemoryTitle,
  isDemoRecord,
} from "../components/ui";

const SOURCE_OPTIONS = [
  "Official API Changelog",
  "Engineering Audit",
  "Vendor Deprecation Notice",
  "Production Incident Report",
  "Internal Documentation",
  "Operator Submission",
];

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
  const [bridgeState, setBridgeState] = useState<{ label: string; dotColor: string }>({
    label: "Checking…",
    dotColor: "#9ca3af",
  });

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

  const sourceOptions = SOURCE_OPTIONS.includes(source)
    ? SOURCE_OPTIONS
    : [source, ...SOURCE_OPTIONS];

  const oldDiffLabel = selectedMemory
    ? `Rev ${selectedMemory.version} · Claim: ${selectedMemory.value || "initial"}`
    : "No claim selected";
  const newDiffLabel = replacementMemory
    ? `Rev ${replacementMemory.version} · Claim: ${replacementMemory.value || "replacement"}`
    : null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Evidence Centre"
        subtitle="Validate incoming observations against stored claims, review version diffs, and coordinate downstream impact analysis."
        actions={
          <button
            type="button"
            onClick={loadSampleContradiction}
            disabled={preparingDemo}
            className="btn btn-primary"
          >
            <FlaskConical size={13} />
            {preparingDemo ? "Preparing Demo…" : "Load Payment API v2 → v3 Demo"}
          </button>
        }
        tutorial={{
          title: "How Evidence Centre Works",
          whatItDoes:
            "Evaluates incoming evidence against an authoritative claim using a deterministic 70% source reliability threshold before triggering version supersession.",
          whyItMatters:
            "Prevents untrusted rumors from overwriting verified facts while automatically retiring claims disproven by reliable changelogs.",
          howToUse: [
            "Select a target memory claim or click Load Payment API v2 → v3 Demo.",
            "Provide the observation text, source, reliability rating, and optional replacement value.",
            "Click Evaluate & Submit Evidence to inspect the diff and affected services.",
            "Run Band.ai collaborative analysis for independent Tom & Jerry verification.",
          ],
          whatHappensNext:
            "Confirmed contradictions supersede the old claim, activate a new revision, and flag dependent decisions at risk.",
          nextStepLabel: "Open Impact Atlas",
          nextStepHref: "/impact",
        }}
      />

      {/* Compact 4-Metric Status Bar */}
      <MetricStrip
        ariaLabel="Evidence status metrics"
        items={[
          {
            label: "Selected Claim Revision",
            value: selectedMemory ? `Rev ${selectedMemory.version}` : "—",
            meta: selectedMemory?.value ? `Claim: ${selectedMemory.value}` : undefined,
          },
          {
            label: "Reliability Threshold",
            value: "≥ 70%",
            meta: `Current: ${reliability}%`,
            dotColor: reliability >= 70 ? "#12b76a" : "#f79009",
          },
          {
            label: "Affected Services",
            value: affectedDecisions.length,
            meta: affectedDecisions.length > 0 ? "downstream" : "none linked",
            dotColor: affectedDecisions.length > 0 ? "#f79009" : "#12b76a",
          },
          {
            label: "Agent Bridge",
            value: bridgeState.label,
            dotColor: bridgeState.dotColor,
          },
        ]}
      />

      <ErrorBanner message={error} />

      {/* Main 2-Column Asymmetric Workbench */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Column (5/12): Unified Claim & Evidence Control Panel */}
        <section className="surface-card overflow-hidden lg:col-span-5">
          {/* Section 1: Existing Claim */}
          <div className="p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[13.5px] font-semibold text-[#202d45]">Existing Claim</h2>
                {selectedMemory && isDemoRecord(selectedMemory.title) && <DemoBadge />}
              </div>
              {selectedMemory && <StatusBadge value={selectedMemory.status} />}
            </div>

            <FormField label="Target memory" htmlFor="evidence-memory-select">
              <select
                id="evidence-memory-select"
                className="field-select"
                value={memoryId}
                onChange={(e) => setMemoryId(e.target.value)}
              >
                {memories.map((m) => (
                  <option key={m.id} value={m.id}>
                    {formatMemoryTitle(m.title)} (Rev {m.version}
                    {m.value ? ` · ${m.value}` : ""} · {m.status})
                  </option>
                ))}
              </select>
            </FormField>

            {selectedMemory && (
              <>
                <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#475467]">
                  {selectedMemory.content}
                </p>

                <div className="mt-3 overflow-hidden rounded-[6px] border border-[#e5e7eb]">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#e5e7eb] bg-[#f8f9fc] text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[#667085]">
                        <th className="px-2.5 py-1.5">Subject</th>
                        <th className="px-2.5 py-1.5">Predicate</th>
                        <th className="px-2.5 py-1.5">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-mono-tabular text-[12px] text-[#202d45]">
                        <td className="px-2.5 py-1.5">{selectedMemory.subject || "—"}</td>
                        <td className="px-2.5 py-1.5 text-[#475467]">
                          {selectedMemory.predicate || "—"}
                        </td>
                        <td className="px-2.5 py-1.5 font-semibold text-[#202d45]">
                          {selectedMemory.value || "—"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="font-mono-tabular mt-2.5 text-[11.5px] text-[#667085]">
                  Validity {selectedMemory.validity_score}% · Reliability{" "}
                  {selectedMemory.source_reliability}%
                </div>
              </>
            )}
          </div>

          {/* Horizontal Divider */}
          <hr className="border-0 border-t border-[#e5e7eb]" />

          {/* Section 2: Incoming Evidence Form */}
          <form onSubmit={handleSubmit} className="space-y-3.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold text-[#202d45]">Incoming Evidence</h2>
              <StatusBadge
                value={reliability >= 70 ? "valid" : "at_risk"}
                label={reliability >= 70 ? "≥ 70% met" : "< 70% low"}
              />
            </div>

            <FormField label="Observation" htmlFor="evidence-content">
              <textarea
                id="evidence-content"
                className="field-textarea"
                placeholder="State the observation or replacement claim (e.g. Payment API v2 discontinued; v3 required)…"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </FormField>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <FormField label="Source" htmlFor="evidence-source">
                <select
                  id="evidence-source"
                  className="field-select"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  {sourceOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </FormField>

              <FormField label="Replacement Value" htmlFor="evidence-replacement">
                <input
                  id="evidence-replacement"
                  className="field-input font-mono-tabular"
                  value={replacementValue}
                  onChange={(e) => setReplacementValue(e.target.value)}
                  placeholder="e.g. v3"
                />
              </FormField>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px]">
                <label htmlFor="evidence-reliability" className="font-medium text-[#475467]">
                  Source Reliability
                </label>
                <span className="font-mono-tabular font-semibold text-[#202d45]">
                  {reliability}%
                </span>
              </div>

              {/* Sleek progress bar with visible 70% threshold tick mark */}
              <div className="relative h-2 w-full rounded-full bg-[#e5e7eb]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${reliability}%`,
                    backgroundColor: reliability >= 70 ? "#202d45" : "#d97706",
                  }}
                />
                <div
                  className="absolute -top-1 h-4 w-[2px] bg-[#202d45]"
                  style={{ left: "70%" }}
                  title="70% confirmation threshold"
                />
              </div>
              <input
                id="evidence-reliability"
                type="range"
                min={0}
                max={100}
                value={reliability}
                onChange={(e) => setReliability(Number(e.target.value))}
                className="mt-1.5 w-full accent-[#202d45]"
              />
              <div className="mt-0.5 flex justify-between font-mono-tabular text-[10.5px] text-[#667085]">
                <span>0%</span>
                <span>70% threshold</span>
                <span>100%</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !memoryId || !content.trim()}
              className="btn btn-primary w-full"
            >
              <Send size={13} />
              {submitting ? "Evaluating Evidence…" : "Evaluate & Submit Evidence"}
            </button>
          </form>
        </section>

        {/* Right Column (7/12): Live Verdict, Diff & Impact */}
        <div className="space-y-4 lg:col-span-7">
          {/* 1. Version Transition Diff Card */}
          <section className="surface-card overflow-hidden">
            <SectionHead
              title="Version Transition Diff"
              subtitle="Deterministic claim revision comparison"
              right={result ? <StatusBadge value={result.contradiction_assessment} /> : null}
            />

            <DiffViewer
              oldLabel={oldDiffLabel}
              oldStatus={selectedMemory?.status || "valid"}
              newLabel={newDiffLabel}
              newStatus={replacementMemory?.status || "valid"}
            />

            {result && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e5e7eb] bg-white px-4 py-2.5 text-[12.5px]">
                <div className="flex min-w-0 items-center gap-2">
                  {result.contradiction_assessment === "confirmed" ? (
                    <AlertTriangle size={14} className="shrink-0 text-[#b42318]" />
                  ) : (
                    <CheckCircle2 size={14} className="shrink-0 text-[#067647]" />
                  )}
                  <span className="truncate font-medium text-[#202d45]">
                    {result.assessment_explanation || result.message}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-3 font-mono-tabular text-[11.5px] text-[#667085]">
                  <span>Rel: {result.reliability}%</span>
                  <span>Sync: {result.hindsight_sync || "—"}</span>
                  {replacementMemory && (
                    <Link
                      href={`/vault?memory=${encodeURIComponent(replacementMemory.id)}`}
                      className="inline-flex items-center gap-1 font-sans font-medium text-[#202d45] hover:underline"
                    >
                      View <ArrowRight size={12} />
                    </Link>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 2. Affected Decisions Data Table */}
          <section className="surface-card overflow-hidden">
            <SectionHead
              title={`Affected Decisions (${affectedDecisions.length})`}
              subtitle="Downstream services linked to the selected claim"
              right={
                <Link
                  href="/impact"
                  className="text-[12px] font-medium text-[#202d45] hover:underline"
                >
                  Open Impact Atlas →
                </Link>
              }
            />
            <DataTable
              headers={[
                { label: "Service" },
                { label: "Impact" },
                { label: "Status" },
                { label: "Action", align: "right" },
              ]}
              empty={
                affectedDecisions.length === 0 ? (
                  <EmptyState
                    title="No downstream decisions linked"
                    description="Link services in Impact Atlas to track cascading risk when this claim changes."
                  />
                ) : null
              }
            >
              {affectedDecisions.map((d) => (
                <tr key={d.id} className="hover:bg-[#f8f9fc]">
                  <td className="px-4 py-2.5 font-medium text-[#202d45]">{d.title}</td>
                  <td className="px-4 py-2.5 font-mono-tabular text-[12px] text-[#667085]">
                    {d.status === "at_risk" ? "Exposed" : "Monitored"}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge value={d.status} />
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    <Link
                      href="/impact"
                      className="inline-flex items-center gap-1 text-[12px] font-medium text-[#202d45] hover:underline"
                    >
                      Inspect →
                    </Link>
                  </td>
                </tr>
              ))}
            </DataTable>
          </section>

          {/* 3. Band.ai Multi-Agent Collaboration Card (CI/CD Check Panel) */}
          {memoryId && (
            <CollaborationPanel
              memoryId={memoryId}
              evidenceId={result?.id || null}
              evidenceContent={content.trim() || null}
              memories={memories}
              decisions={decisions}
              onBridgeStateChange={setBridgeState}
            />
          )}
        </div>
      </div>

      {/* Collapsible Raw Evidence History */}
      <DisclosureSection
        title="Raw Evidence History"
        subtitle="Previously evaluated evidence records and reliability ratings"
        badge={`${history.length} records`}
        icon={<FileText size={14} />}
      >
        <DataTable
          headers={[
            { label: "Assessment" },
            { label: "Observation" },
            { label: "Reliability" },
            { label: "Observed", align: "right" },
          ]}
          empty={
            history.length === 0 ? (
              <EmptyState title="No evidence observations recorded yet." />
            ) : null
          }
        >
          {history.slice(0, 15).map((ev) => (
            <tr key={ev.id} className="hover:bg-[#f8f9fc]">
              <td className="px-4 py-2">
                <StatusBadge value={ev.contradiction_assessment} />
              </td>
              <td className="px-4 py-2 text-[#202d45]">{ev.content}</td>
              <td className="px-4 py-2 font-mono-tabular text-[12px] text-[#475467]">
                {ev.reliability}%
              </td>
              <td className="px-4 py-2 text-right font-mono-tabular text-[12px] text-[#667085]">
                {formatDateTime(ev.observation_at)}
              </td>
            </tr>
          ))}
        </DataTable>
      </DisclosureSection>
    </div>
  );
}
