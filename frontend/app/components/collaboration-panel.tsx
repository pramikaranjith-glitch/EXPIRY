"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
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
import { ErrorBanner, SectionHead, StatusPill, formatDateTime } from "./ui";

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
    <section className="surface-card overflow-hidden">
      <SectionHead
        title="Band.ai Multi-Agent Collaboration"
        subtitle="Optional advisory analysis by @pramikaranjith/tom (Validation) & @pramikaranjith/jerry (Impact) — authoritative DB rules remain separate."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => refreshAll(memoryId)}
              className="btn btn-sm"
              title="Refresh Band agent presence and task status"
            >
              <RefreshCw size={13} />
              Refresh
            </button>
            <button
              type="button"
              onClick={() => handleRun(false)}
              disabled={launching || !memoryId}
              className="btn btn-primary btn-sm"
            >
              <Sparkles size={13} />
              {launching ? "Dispatching…" : "Run Collaborative Analysis"}
            </button>
          </div>
        }
      />

      <div className="space-y-4 p-4">
        <ErrorBanner message={error} />

        {/* Real Agent Presence & Room Link Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#ddd3cf] bg-[#faf7f4] px-3.5 py-2.5 text-[13px]">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Bot size={15} className="text-[#704553]" />
              <span className="font-medium text-[#292229]">Band Bridge:</span>
              <StatusPill
                value={
                  status?.reachable ? "connected" : status?.configured ? "degraded" : "unverified"
                }
              />
            </div>

            <div className="flex items-center gap-1.5 text-[12.5px]">
              <span
                className={`h-2 w-2 rounded-full ${
                  tomAgent?.online ? "bg-[#56734d]" : "bg-[#8b8085]"
                }`}
              />
              <span className="font-mono-tabular text-[#292229]">
                {tomAgent?.handle || "@pramikaranjith/tom"}
              </span>
              <span className="text-[#6f646b]">
                ({tomAgent?.online ? "online" : tomAgent?.found ? "offline" : "unverified"})
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[12.5px]">
              <span
                className={`h-2 w-2 rounded-full ${
                  jerryAgent?.online ? "bg-[#56734d]" : "bg-[#8b8085]"
                }`}
              />
              <span className="font-mono-tabular text-[#292229]">
                {jerryAgent?.handle || "@pramikaranjith/jerry"}
              </span>
              <span className="text-[#6f646b]">
                ({jerryAgent?.online ? "online" : jerryAgent?.found ? "offline" : "unverified"})
              </span>
            </div>
          </div>

          {status && !status.configured && (
            <span className="text-[12px] text-[#9d7434]">
              BAND_API_KEY not configured on server — deterministic validation remains unaffected.
            </span>
          )}
          {status?.configured && status.error && (
            <span className="text-[12px] text-[#9b4447]">{status.error}</span>
          )}
        </div>

        {/* Active Task View */}
        {!activeTask ? (
          <div className="rounded-lg border border-dashed border-[#ddd3cf] bg-[#faf7f4] p-6 text-center text-[13.5px] text-[#6f646b]">
            Click <strong>Run Collaborative Analysis</strong> to create a Band room, dispatch this
            memory &amp; evidence to Tom, and have Tom delegate downstream dependency analysis to
            Jerry.
          </div>
        ) : (
          <div className="space-y-4">
            {/* Task Progress Header — strictly separate from knowledge validity verdicts */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#ddd3cf] bg-[#fffcfa] p-3.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[#6f646b]">
                  Task Execution:
                </span>
                <StatusPill value={activeTask.status} />
                <span className="font-mono-tabular text-[12.5px] text-[#584e55]">
                  Task {activeTask.task_id.slice(0, 8)}
                </span>
                {activeTask.duplicate && (
                  <span className="rounded-full border border-[#ddd3cf] bg-[#faf7f4] px-2 py-0.5 text-[11px] text-[#6f646b]">
                    Deduplicated
                  </span>
                )}
                {activeTask.duration_ms !== null && activeTask.duration_ms !== undefined && (
                  <span className="inline-flex items-center gap-1 font-mono-tabular text-[12px] text-[#6f646b]">
                    <Clock3 size={12} />
                    {(activeTask.duration_ms / 1000).toFixed(1)}s
                  </span>
                )}
                <span className="text-[12px] text-[#6f646b]">
                  Hindsight: <strong className="text-[#292229]">{activeTask.hindsight_sync_status}</strong>
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeTask.band_room_url && (
                  <a
                    href={activeTask.band_room_url}
                    target="_blank"
                    rel="noreferrer"
                    className="btn btn-sm"
                  >
                    Open Band Room
                    <ExternalLink size={12} />
                  </a>
                )}
                {(activeTask.status === "failed" || activeTask.status === "timed_out") && (
                  <button
                    type="button"
                    onClick={() => handleRetry(activeTask.task_id)}
                    disabled={launching}
                    className="btn btn-primary btn-sm"
                  >
                    <RotateCcw size={12} />
                    Retry
                  </button>
                )}
              </div>
            </div>

            {activeTask.error_detail && (
              <div className="flex items-start gap-2 rounded-lg border border-[#e2b8ba] bg-[#faebeb] p-3 text-[13px] text-[#7d3638]">
                <ShieldAlert size={16} className="mt-0.5 shrink-0" />
                <div>
                  <div className="font-semibold">Collaboration {activeTask.status}</div>
                  <div className="mt-0.5">{activeTask.error_detail}</div>
                </div>
              </div>
            )}

            {/* Side-by-Side Agent Reports: Tom + Jerry */}
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              {/* Tom Validation Report */}
              <div className="rounded-lg border border-[#ddd3cf] bg-[#faf7f4] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#704553]">
                    Tom — Knowledge Verdict
                  </span>
                  {activeTask.tom_report && <StatusPill value={activeTask.tom_report.verdict} />}
                </div>
                {!activeTask.tom_report ? (
                  <p className="mt-3 text-[13px] text-[#6f646b]">
                    {activeTask.status === "running" || activeTask.status === "pending"
                      ? "Waiting for @pramikaranjith/tom validation response…"
                      : "No validation report returned by Tom."}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2 text-[13.5px]">
                    <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[12px] text-[#584e55]">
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
                    <p className="leading-relaxed text-[#292229]">
                      {cleanBandDisplay(activeTask.tom_report.rationale)}
                    </p>
                    <div className="rounded border border-[#ddd3cf] bg-white px-3 py-2 text-[12.5px] text-[#584e55]">
                      <strong>Recommended action:</strong>{" "}
                      {cleanBandDisplay(activeTask.tom_report.recommended_action)}
                    </div>
                  </div>
                )}
              </div>

              {/* Jerry Dependency Impact Report */}
              <div className="rounded-lg border border-[#ddd3cf] bg-[#faf7f4] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[#704553]">
                    Jerry — Dependency Impact
                  </span>
                  {activeTask.jerry_report && (
                    <StatusPill value={activeTask.jerry_report.severity} />
                  )}
                </div>
                {!activeTask.jerry_report ? (
                  <p className="mt-3 text-[13px] text-[#6f646b]">
                    {activeTask.status === "running" || activeTask.status === "pending"
                      ? "Waiting for @pramikaranjith/jerry impact analysis…"
                      : "No dependency impact report returned by Jerry."}
                  </p>
                ) : (
                  <div className="mt-3 space-y-2.5 text-[13.5px]">
                    <div className="flex flex-wrap items-center gap-3 font-mono-tabular text-[12px] text-[#584e55]">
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
                    <p className="leading-relaxed text-[#292229]">
                      {cleanBandDisplay(activeTask.jerry_report.impact_summary)}
                    </p>
                    {(activeTask.jerry_report.affected_decision_ids.length > 0 ||
                      activeTask.jerry_report.affected_memory_ids.length > 0) && (
                      <div className="space-y-1.5 rounded border border-[#ddd3cf] bg-white p-2.5 text-[12px]">
                        {activeTask.jerry_report.affected_decision_ids.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#584e55]">Decisions:</span>
                            {activeTask.jerry_report.affected_decision_ids.map((id) => {
                              const dec = (decisions ?? fallbackDecisions).find((d) => d.id === id);
                              return (
                                <span
                                  key={id}
                                  className="rounded-full border border-[#e3cba1] bg-[#fbf3e5] px-2.5 py-0.5 font-medium text-[#7a5d29]"
                                >
                                  {dec ? dec.title : id.slice(0, 8)}
                                </span>
                              );
                            })}
                          </div>
                        )}
                        {activeTask.jerry_report.affected_memory_ids.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[#584e55]">Memories:</span>
                            {activeTask.jerry_report.affected_memory_ids.map((id) => {
                              const mem = memories.find((m) => m.id === id);
                              return (
                                <span
                                  key={id}
                                  className="rounded-full border border-[#d7c3cc] bg-[#f5ede7] px-2.5 py-0.5 font-medium text-[#5a3846]"
                                >
                                  {mem ? mem.title : id.slice(0, 8)}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                    {activeTask.jerry_report.recommended_mitigations.length > 0 && (
                      <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-[#584e55]">
                        {activeTask.jerry_report.recommended_mitigations.map((m, i) => (
                          <li key={i}>{cleanBandDisplay(m)}</li>
                        ))}
                      </ul>
                    )}
                    {activeTask.jerry_report.invalid_or_unrecognized_ids.length > 0 && (
                      <div className="rounded border border-[#e3cba1] bg-[#fbf3e5] px-2.5 py-1.5 text-[11.5px] text-[#7a5d29]">
                        Filtered {activeTask.jerry_report.invalid_or_unrecognized_ids.length}{" "}
                        unverified ID(s) not present in PostgreSQL.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Real Band Communication Timeline */}
            {activeTask.timeline && activeTask.timeline.length > 0 && (
              <div className="rounded-lg border border-[#ddd3cf] bg-[#fffcfa]">
                <div className="flex items-center gap-2 border-b border-[#ddd3cf] px-3.5 py-2.5 text-[12.5px] font-semibold text-[#292229]">
                  <MessageSquare size={14} className="text-[#704553]" />
                  Agent Communication Timeline ({activeTask.timeline.length})
                </div>
                <div className="max-h-60 divide-y divide-[#ddd3cf] overflow-y-auto">
                  {activeTask.timeline.map((msg) => (
                    <div key={msg.id} className="px-3.5 py-2.5 text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#704553]">{msg.sender_name}</span>
                        <span className="font-mono-tabular text-[11.5px] text-[#6f646b]">
                          {formatDateTime(msg.inserted_at)}
                        </span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[#584e55]">
                        {cleanBandDisplay(msg.content)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Task History Switcher */}
            {tasks.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 pt-1 text-[12px]">
                <span className="text-[#6f646b]">Previous tasks:</span>
                {tasks.slice(0, 5).map((t) => (
                  <button
                    key={t.task_id}
                    type="button"
                    onClick={() => setActiveTask(t)}
                    className={`rounded-md border px-2.5 py-1 font-mono-tabular transition ${
                      t.task_id === activeTask.task_id
                        ? "border-[#704553] bg-[#f5ede7] font-semibold text-[#704553]"
                        : "border-[#ddd3cf] bg-[#faf7f4] text-[#584e55]"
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
