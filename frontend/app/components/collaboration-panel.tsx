"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Clock3,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  BandStatusResponse,
  CollaborationRecord,
  DecisionRecord,
  MemoryRecord,
} from "../lib/types";
import {
  DisclosureSection,
  ErrorBanner,
  SectionHead,
  StatusPill,
  formatDateTime,
  formatMemoryTitle,
} from "./ui";

function cleanBandDisplay(text: string): string {
  return text
    .replace(/@\[\[[0-9a-fA-F-]+\]\](\/[a-zA-Z0-9_-]+)?/g, (_, handle) =>
      handle ? `@${handle.slice(1)}` : "@agent"
    )
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function CollaborationPanel({
  memoryId,
  evidenceId,
  evidenceContent,
  memories = [],
  decisions,
}: {
  memoryId: string;
  evidenceId?: string | null;
  evidenceContent?: string | null;
  memories?: MemoryRecord[];
  decisions?: DecisionRecord[];
}) {
  const [status, setStatus] = useState<BandStatusResponse | null>(null);
  const [tasks, setTasks] = useState<CollaborationRecord[]>([]);
  const [activeTask, setActiveTask] = useState<CollaborationRecord | null>(null);
  const [fallbackDecisions, setFallbackDecisions] = useState<DecisionRecord[]>([]);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");

  const refreshAll = useCallback(async (targetMemId: string) => {
    try {
      const [st, list] = await Promise.all([
        expiryApi.bandStatus().catch(() => null),
        expiryApi.collaborations(targetMemId).catch(() => ({ items: [] })),
      ]);
      if (st) setStatus(st);
      const items = list.items || [];
      setTasks(items);
      if (items.length > 0) {
        setActiveTask((prev) =>
          prev && items.some((t) => t.task_id === prev.task_id)
            ? items.find((t) => t.task_id === prev.task_id) || items[0]
            : items[0]
        );
      } else {
        setActiveTask(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load Band collaboration status.");
    }
  }, []);

  useEffect(() => {
    if (decisions !== undefined) return;
    let active = true;
    expiryApi
      .decisions()
      .then((res) => {
        if (active) setFallbackDecisions(res.items || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [decisions]);

  useEffect(() => {
    if (!memoryId) return;
    let active = true;
    Promise.all([
      expiryApi.bandStatus().catch(() => null),
      expiryApi.collaborations(memoryId).catch(() => ({ items: [] })),
    ]).then(([st, list]) => {
      if (!active) return;
      if (st) setStatus(st);
      const items = list.items || [];
      setTasks(items);
      setActiveTask(items[0] || null);
    });
    return () => {
      active = false;
    };
  }, [memoryId]);

  // Poll active task while pending or running
  useEffect(() => {
    if (!activeTask || (activeTask.status !== "pending" && activeTask.status !== "running")) {
      return;
    }
    const timer = setInterval(() => {
      expiryApi
        .collaborationTask(activeTask.task_id)
        .then((updated) => {
          setActiveTask(updated);
          setTasks((prev) =>
            prev.map((t) => (t.task_id === updated.task_id ? updated : t))
          );
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [activeTask]);

  async function handleRun(force = false) {
    if (!memoryId) return;
    setLaunching(true);
    setError("");
    try {
      const task = await expiryApi.runCollaboration({
        memory_id: memoryId,
        evidence_id: evidenceId || null,
        evidence_content: evidenceContent || null,
        force,
      });
      setActiveTask(task);
      setTasks((prev) => [task, ...prev.filter((t) => t.task_id !== task.task_id)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to start Band collaboration.");
    } finally {
      setLaunching(false);
    }
  }

  async function handleRetry(taskId: string) {
    setLaunching(true);
    setError("");
    try {
      const task = await expiryApi.retryCollaboration(taskId);
      setActiveTask(task);
      setTasks((prev) => [task, ...prev]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to retry collaboration.");
    } finally {
      setLaunching(false);
    }
  }

  const tomAgent = status?.agents?.find((a) => a.handle.includes("tom"));
  const jerryAgent = status?.agents?.find((a) => a.handle.includes("jerry"));

  return (
    <section id="collaboration" className="surface-card overflow-hidden">
      <SectionHead
        title="Band.ai Multi-Agent Collaboration"
        subtitle="Advisory claim review by @pramikaranjith/tom and downstream impact triage by @pramikaranjith/jerry — authoritative DB rules remain separate."
        right={
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => refreshAll(memoryId)}
              className="btn btn-sm"
              title="Refresh Band agent connection status"
            >
              <RefreshCw size={15} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => handleRun(false)}
              disabled={
                launching ||
                !memoryId ||
                activeTask?.status === "running" ||
                activeTask?.status === "pending"
              }
              className="btn btn-primary !whitespace-normal text-center"
            >
              <Sparkles size={17} />
              {launching
                ? "Dispatching…"
                : activeTask?.status === "running" || activeTask?.status === "pending"
                ? "Agents Collaborating…"
                : "Run Collaborative Analysis"}
            </button>
          </div>
        }
      />

      <div className="space-y-5 p-6">
        <ErrorBanner message={error} />

        {/* Real Agent Presence Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] px-4 py-3 text-[15px]">
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex items-center gap-2.5">
              <Bot size={18} className="text-[#704553]" />
              <span className="font-semibold text-[#261e25]">Band Bridge:</span>
              <StatusPill
                value={
                  status?.reachable ? "connected" : status?.configured ? "degraded" : "unverified"
                }
              />
            </div>

            <div className="flex items-center gap-2 text-[14.5px]">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  tomAgent?.online ? "bg-[#4d6b45]" : "bg-[#685c63]"
                }`}
              />
              <span className="font-mono-tabular font-medium text-[#261e25]">
                {tomAgent?.handle || "@pramikaranjith/tom"}
              </span>
              <span className="text-[#685c63]">
                ({tomAgent?.online ? "online" : tomAgent?.found ? "offline" : "unverified"})
              </span>
            </div>

            <div className="flex items-center gap-2 text-[14.5px]">
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  jerryAgent?.online ? "bg-[#4d6b45]" : "bg-[#685c63]"
                }`}
              />
              <span className="font-mono-tabular font-medium text-[#261e25]">
                {jerryAgent?.handle || "@pramikaranjith/jerry"}
              </span>
              <span className="text-[#685c63]">
                ({jerryAgent?.online ? "online" : jerryAgent?.found ? "offline" : "unverified"})
              </span>
            </div>
          </div>

          {status && !status.configured && (
            <span className="text-[14px] text-[#8f6728]">
              BAND_API_KEY not configured on server — deterministic validation remains unaffected.
            </span>
          )}
          {status?.configured && status.error && (
            <span className="text-[14px] text-[#923c40]">{status.error}</span>
          )}
        </div>

        {/* Active Task View */}
        {!activeTask ? (
          <div className="rounded-xl border-2 border-dashed border-[#d4c6bf] bg-[#faf7f4] p-7 text-center text-[16px] text-[#534750]">
            Click <strong>Run Collaborative Analysis</strong> to dispatch this memory &amp; evidence to{" "}
            <strong>Tom</strong>, who validates the claim and delegates downstream impact analysis to{" "}
            <strong>Jerry</strong>.
          </div>
        ) : (
          <div className="space-y-5">
            {/* Task Progress Header — strictly separate from knowledge validity verdicts */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-[#d4c6bf] bg-[#fffcfa] p-4">
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[13.5px] font-semibold uppercase tracking-[0.09em] text-[#685c63]">
                  Task Execution:
                </span>
                <StatusPill value={activeTask.status} />
                <span className="font-mono-tabular text-[14px] text-[#534750]">
                  Task {activeTask.task_id.slice(0, 8)}
                </span>
                {activeTask.duplicate && (
                  <span className="rounded-full border border-[#d4c6bf] bg-[#faf7f4] px-3 py-0.5 text-[13px] font-medium text-[#534750]">
                    Deduplicated
                  </span>
                )}
                {activeTask.duration_ms !== null && activeTask.duration_ms !== undefined && (
                  <span className="inline-flex items-center gap-1.5 font-mono-tabular text-[14px] text-[#685c63]">
                    <Clock3 size={15} />
                    {(activeTask.duration_ms / 1000).toFixed(1)}s
                  </span>
                )}
                <span className="text-[14px] text-[#685c63]">
                  Hindsight: <strong className="text-[#261e25]">{activeTask.hindsight_sync_status}</strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {activeTask.band_room_url && (
                  <a
                    href={activeTask.band_room_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm"
                  >
                    Open Band Room
                    <ExternalLink size={14} />
                  </a>
                )}
                {activeTask.status === "completed" && (
                  <Link href="/impact" className="btn btn-primary btn-sm">
                    Inspect Impact Atlas <ArrowRight size={15} />
                  </Link>
                )}
                {(activeTask.status === "failed" || activeTask.status === "timed_out") && (
                  <button
                    type="button"
                    onClick={() => handleRetry(activeTask.task_id)}
                    disabled={launching}
                    className="btn btn-primary btn-sm"
                  >
                    <RotateCcw size={14} />
                    Retry
                  </button>
                )}
              </div>
            </div>

            {activeTask.error_detail && (
              <div className="flex items-start gap-3 rounded-xl border-2 border-[#dcabae] bg-[#fae9ea] p-4 text-[15px] text-[#7d3638]">
                <ShieldAlert size={18} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">Collaboration {activeTask.status}</div>
                  <div className="mt-0.5">{activeTask.error_detail}</div>
                </div>
              </div>
            )}

            {/* Side-by-Side Agent Reports: Tom + Jerry */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* Tom Validation Report */}
              <div className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold uppercase tracking-[0.09em] text-[#704553]">
                    Tom — Knowledge Verdict
                  </span>
                  {activeTask.tom_report && <StatusPill value={activeTask.tom_report.verdict} />}
                </div>
                {!activeTask.tom_report ? (
                  <p className="mt-4 text-[15.5px] text-[#685c63]">
                    {activeTask.status === "running" || activeTask.status === "pending"
                      ? "Waiting for @pramikaranjith/tom validation response…"
                      : "No validation report returned by Tom."}
                  </p>
                ) : (
                  <div className="mt-4 space-y-3 text-[16px]">
                    <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[13.5px] text-[#534750]">
                      <span>Verdict: {activeTask.tom_report.verdict.replace(/_/g, " ")}</span>
                      <span>·</span>
                      <span>Confidence: {activeTask.tom_report.confidence}%</span>
                      <span>·</span>
                      <span>
                        Contradicts claim:{" "}
                        {activeTask.tom_report.contradicts_current_claim ? "Yes" : "No"}
                      </span>
                      <span>·</span>
                      <span>
                        Schema: {activeTask.tom_report.schema_validated ? "Verified" : "Text fallback"}
                      </span>
                    </div>
                    <p className="leading-relaxed text-[#261e25]">
                      {cleanBandDisplay(activeTask.tom_report.rationale)}
                    </p>
                    <div className="rounded-lg border border-[#d4c6bf] bg-white px-4 py-3 text-[15px] text-[#534750]">
                      <strong>Recommended action:</strong>{" "}
                      {cleanBandDisplay(activeTask.tom_report.recommended_action)}
                    </div>
                  </div>
                )}
              </div>

              {/* Jerry Dependency Impact Report */}
              <div className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[14px] font-semibold uppercase tracking-[0.09em] text-[#704553]">
                    Jerry — Dependency Impact
                  </span>
                  {activeTask.jerry_report && (
                    <StatusPill value={activeTask.jerry_report.severity} />
                  )}
                </div>
                {!activeTask.jerry_report ? (
                  <p className="mt-4 text-[15.5px] text-[#685c63]">
                    {activeTask.status === "running" || activeTask.status === "pending"
                      ? "Waiting for @pramikaranjith/jerry impact analysis…"
                      : "No dependency impact report returned by Jerry."}
                  </p>
                ) : (
                  <div className="mt-4 space-y-3 text-[16px]">
                    <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[13.5px] text-[#534750]">
                      <span>Impact severity: {activeTask.jerry_report.severity}</span>
                      <span>·</span>
                      <span>
                        Affected decisions: {activeTask.jerry_report.affected_decision_ids.length}
                      </span>
                      <span>·</span>
                      <span>
                        Affected memories: {activeTask.jerry_report.affected_memory_ids.length}
                      </span>
                    </div>
                    <p className="leading-relaxed text-[#261e25]">
                      {cleanBandDisplay(activeTask.jerry_report.impact_summary)}
                    </p>
                    {(activeTask.jerry_report.affected_decision_ids.length > 0 ||
                      activeTask.jerry_report.affected_memory_ids.length > 0) && (
                      <div className="space-y-2 rounded-lg border border-[#d4c6bf] bg-white p-3.5 text-[14px]">
                        {activeTask.jerry_report.affected_decision_ids.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#534750]">Decisions:</span>
                            {activeTask.jerry_report.affected_decision_ids.map((id) => {
                              const dec = (decisions ?? fallbackDecisions).find((d) => d.id === id);
                              return (
                                <span
                                  key={id}
                                  className="rounded-full border border-[#dbbe89] bg-[#fbf2e2] px-3 py-1 font-medium text-[#7a5822]"
                                >
                                  {dec ? dec.title : id.slice(0, 8)}
                                </span>
                              );
                            })}
                          </div>
                        )}
                        {activeTask.jerry_report.affected_memory_ids.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-[#534750]">Memories:</span>
                            {activeTask.jerry_report.affected_memory_ids.map((id) => {
                              const mem = memories.find((m) => m.id === id);
                              return (
                                <span
                                  key={id}
                                  className="rounded-full border border-[#cbb3cb] bg-[#f3ebf4] px-3 py-1 font-medium text-[#5a3846]"
                                >
                                  {mem ? formatMemoryTitle(mem.title) : id.slice(0, 8)}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                    {activeTask.jerry_report.recommended_mitigations.length > 0 && (
                      <ul className="list-disc space-y-1.5 pl-5 text-[15px] text-[#534750]">
                        {activeTask.jerry_report.recommended_mitigations.map((m, i) => (
                          <li key={i}>{cleanBandDisplay(m)}</li>
                        ))}
                      </ul>
                    )}
                    {activeTask.jerry_report.invalid_or_unrecognized_ids.length > 0 && (
                      <div className="rounded-lg border border-[#dbbe89] bg-[#fbf2e2] px-3 py-2 text-[13.5px] text-[#7a5d29]">
                        Filtered {activeTask.jerry_report.invalid_or_unrecognized_ids.length}{" "}
                        unverified ID(s) not present in PostgreSQL.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Progressive Disclosure: Inspect Agent Communication Timeline */}
            {activeTask.timeline && activeTask.timeline.length > 0 && (
              <DisclosureSection
                title="Inspect Agent Communication"
                subtitle="View the step-by-step Band.ai room messages exchanged between EXPIRY, Tom, and Jerry."
                badge={`${activeTask.timeline.length} messages`}
                icon={<MessageSquare size={18} />}
              >
                <div className="max-h-80 divide-y divide-[#d4c6bf] overflow-y-auto rounded-xl border border-[#d4c6bf] bg-[#fffcfa]">
                  {activeTask.timeline.map((msg) => (
                    <div key={msg.id} className="px-4 py-3.5 text-[15px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#704553]">{msg.sender_name}</span>
                        <span className="font-mono-tabular text-[13px] text-[#685c63]">
                          {formatDateTime(msg.inserted_at)}
                        </span>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-[14.5px] leading-relaxed text-[#534750]">
                        {cleanBandDisplay(msg.content)}
                      </p>
                    </div>
                  ))}
                </div>
              </DisclosureSection>
            )}

            {/* Task History Switcher */}
            {tasks.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[14px]">
                <span className="text-[#685c63]">Previous tasks:</span>
                {tasks.slice(0, 5).map((t) => (
                  <button
                    key={t.task_id}
                    type="button"
                    onClick={() => setActiveTask(t)}
                    className={`rounded-lg border-2 px-3 py-1.5 font-mono-tabular transition ${
                      t.task_id === activeTask.task_id
                        ? "border-[#704553] bg-[#f5ede7] font-semibold text-[#704553]"
                        : "border-[#d4c6bf] bg-[#faf7f4] text-[#534750] hover:border-[#704553]"
                    }`}
                  >
                    {t.task_id.slice(0, 8)} ({t.status})
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
