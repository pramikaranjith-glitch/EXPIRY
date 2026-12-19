"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Clock3,
  ExternalLink,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  BandStatusResponse,
  CollaborationRecord,
  DecisionRecord,
  MemoryRecord,
} from "../lib/types";
import {
  AgentReport,
  EmptyState,
  ErrorBanner,
  LogDrawer,
  StatusBadge,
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
  onBridgeStateChange,
}: {
  memoryId: string;
  evidenceId?: string | null;
  evidenceContent?: string | null;
  memories?: MemoryRecord[];
  decisions?: DecisionRecord[];
  onBridgeStateChange?: (state: { label: string; dotColor: string }) => void;
}) {
  const [status, setStatus] = useState<BandStatusResponse | null>(null);
  const [tasks, setTasks] = useState<CollaborationRecord[]>([]);
  const [activeTask, setActiveTask] = useState<CollaborationRecord | null>(null);
  const [fallbackDecisions, setFallbackDecisions] = useState<DecisionRecord[]>([]);
  const [launching, setLaunching] = useState(false);
  const [error, setError] = useState("");

  const notifyBridge = useCallback(
    (st: BandStatusResponse | null, task: CollaborationRecord | null) => {
      if (!onBridgeStateChange) return;
      if (task?.status === "running" || task?.status === "pending") {
        onBridgeStateChange({ label: "Running", dotColor: "#175cd3" });
      } else if (st?.reachable) {
        onBridgeStateChange({ label: "Connected", dotColor: "#12b76a" });
      } else if (st?.configured) {
        onBridgeStateChange({ label: "Degraded", dotColor: "#f79009" });
      } else {
        onBridgeStateChange({ label: "Unverified", dotColor: "#9ca3af" });
      }
    },
    [onBridgeStateChange]
  );

  const refreshAll = useCallback(
    async (targetMemId: string) => {
      try {
        const [st, list] = await Promise.all([
          expiryApi.bandStatus().catch(() => null),
          expiryApi.collaborations(targetMemId).catch(() => ({ items: [] })),
        ]);
        if (st) setStatus(st);
        const items = list.items || [];
        setTasks(items);
        const nextTask =
          items.length > 0
            ? activeTask && items.some((t) => t.task_id === activeTask.task_id)
              ? items.find((t) => t.task_id === activeTask.task_id) || items[0]
              : items[0]
            : null;
        setActiveTask(nextTask);
        notifyBridge(st, nextTask);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load Band collaboration status.");
      }
    },
    [activeTask, notifyBridge]
  );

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
      const next = items[0] || null;
      setActiveTask(next);
      notifyBridge(st, next);
    });
    return () => {
      active = false;
    };
  }, [memoryId, notifyBridge]);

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
          notifyBridge(status, updated);
        })
        .catch(() => {});
    }, 2000);
    return () => clearInterval(timer);
  }, [activeTask, status, notifyBridge]);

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
      notifyBridge(status, task);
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
      notifyBridge(status, task);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to retry collaboration.");
    } finally {
      setLaunching(false);
    }
  }

  const tomAgent = status?.agents?.find((a) => a.handle.includes("tom"));
  const jerryAgent = status?.agents?.find((a) => a.handle.includes("jerry"));
  const isRunning = activeTask?.status === "running" || activeTask?.status === "pending";
  const bridgeDotClass = isRunning
    ? "bg-[#175cd3]"
    : status?.reachable
    ? "bg-[#12b76a]"
    : status?.configured
    ? "bg-[#f79009]"
    : "bg-[#9ca3af]";

  return (
    <section id="collaboration" className="surface-card overflow-hidden">
      {/* CI/CD Check Panel Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#e5e7eb] bg-[#f8f9fc] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <span className={`h-2 w-2 shrink-0 rounded-full ${bridgeDotClass}`} />
          <span className="text-[13px] font-semibold text-[#202d45]">Band Bridge</span>
          <StatusBadge
            value={
              isRunning
                ? "running"
                : status?.reachable
                ? "connected"
                : status?.configured
                ? "degraded"
                : "unverified"
            }
          />
          {activeTask && (
            <span className="font-mono-tabular rounded-[4px] border border-[#e5e7eb] bg-white px-1.5 py-0.5 text-[11px] text-[#475467]">
              {activeTask.task_id.slice(0, 8)}
            </span>
          )}
          {activeTask?.duration_ms !== null && activeTask?.duration_ms !== undefined && (
            <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] text-[#667085]">
              <Clock3 size={11} />
              {(activeTask.duration_ms / 1000).toFixed(1)}s
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => refreshAll(memoryId)}
            className="btn btn-sm"
            title="Refresh Band agent status"
          >
            <RefreshCw size={12} />
            Refresh
          </button>
          {activeTask?.band_room_url && (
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
          <button
            type="button"
            onClick={() => handleRun(false)}
            disabled={launching || !memoryId || isRunning}
            className="btn btn-primary btn-sm"
          >
            <Play size={12} />
            {launching
              ? "Dispatching…"
              : isRunning
              ? "Running…"
              : "Run Analysis"}
          </button>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <ErrorBanner message={error} />

        {/* Subtle Agent Presence & Task Metadata Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e7eb] pb-2.5 text-[11.5px] text-[#667085]">
          <div className="flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  tomAgent?.online ? "bg-[#12b76a]" : "bg-[#9ca3af]"
                }`}
              />
              {tomAgent?.handle || "@pramikaranjith/tom"}
              <span className="text-[#9ca3af]">
                {tomAgent?.online ? "online" : tomAgent?.found ? "offline" : "—"}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono-tabular">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  jerryAgent?.online ? "bg-[#12b76a]" : "bg-[#9ca3af]"
                }`}
              />
              {jerryAgent?.handle || "@pramikaranjith/jerry"}
              <span className="text-[#9ca3af]">
                {jerryAgent?.online ? "online" : jerryAgent?.found ? "offline" : "—"}
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {activeTask && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  Task: <StatusBadge value={activeTask.status} />
                </span>
                <span className="font-mono-tabular">
                  Hindsight:{" "}
                  <strong className="font-semibold text-[#202d45]">
                    {activeTask.hindsight_sync_status}
                  </strong>
                </span>
              </>
            )}
            {status && !status.configured && (
              <span className="text-[#b54708]">
                BAND_API_KEY not configured — deterministic checks unaffected.
              </span>
            )}
            {status?.configured && status.error && (
              <span className="text-[#b42318]">{status.error}</span>
            )}
          </div>
        </div>

        {!activeTask ? (
          <EmptyState
            title="No collaborative review run for this claim yet"
            description="Run Analysis dispatches this memory and evidence to Tom for knowledge validation and Jerry for downstream dependency triage."
          />
        ) : (
          <div className="space-y-3">
            {activeTask.error_detail && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-[#fecdca] bg-[#fef3f2] px-3 py-2 text-[12.5px] text-[#b42318]">
                <div className="flex items-start gap-2">
                  <ShieldAlert size={14} className="mt-0.5 shrink-0" />
                  <span>
                    <strong className="font-semibold">Collaboration {activeTask.status}:</strong>{" "}
                    {activeTask.error_detail}
                  </span>
                </div>
                {(activeTask.status === "failed" || activeTask.status === "timed_out") && (
                  <button
                    type="button"
                    onClick={() => handleRetry(activeTask.task_id)}
                    disabled={launching}
                    className="btn btn-sm"
                  >
                    <RotateCcw size={12} />
                    Retry
                  </button>
                )}
              </div>
            )}

            {/* 2-Column Compact Split: Tom + Jerry */}
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <AgentReport
                title="Tom — Knowledge Verdict"
                handle={tomAgent?.handle || "@pramikaranjith/tom"}
                status={activeTask.tom_report?.verdict}
                meta={
                  activeTask.tom_report ? (
                    <>
                      <span>Confidence: {activeTask.tom_report.confidence}%</span>
                      <span>·</span>
                      <span>
                        Contradicts:{" "}
                        {activeTask.tom_report.contradicts_current_claim ? "yes" : "no"}
                      </span>
                      <span>·</span>
                      <span>
                        Schema:{" "}
                        {activeTask.tom_report.schema_validated ? "verified" : "fallback"}
                      </span>
                    </>
                  ) : null
                }
              >
                {!activeTask.tom_report ? (
                  <p className="text-[12.5px] text-[#667085]">
                    {isRunning
                      ? "Waiting for validation response…"
                      : "No validation report returned."}
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[12.5px] text-[#202d45]">
                      {cleanBandDisplay(activeTask.tom_report.rationale)}
                    </p>
                    <p className="border-t border-[#e5e7eb] pt-2 text-[12px] text-[#475467]">
                      <strong className="font-medium text-[#202d45]">Action:</strong>{" "}
                      {cleanBandDisplay(activeTask.tom_report.recommended_action)}
                    </p>
                  </div>
                )}
              </AgentReport>

              <AgentReport
                title="Jerry — Dependency Impact"
                handle={jerryAgent?.handle || "@pramikaranjith/jerry"}
                status={activeTask.jerry_report?.severity}
                meta={
                  activeTask.jerry_report ? (
                    <>
                      <span>Decisions: {activeTask.jerry_report.affected_decision_ids.length}</span>
                      <span>·</span>
                      <span>Memories: {activeTask.jerry_report.affected_memory_ids.length}</span>
                    </>
                  ) : null
                }
              >
                {!activeTask.jerry_report ? (
                  <p className="text-[12.5px] text-[#667085]">
                    {isRunning
                      ? "Waiting for dependency impact analysis…"
                      : "No dependency impact report returned."}
                  </p>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[12.5px] text-[#202d45]">
                      {cleanBandDisplay(activeTask.jerry_report.impact_summary)}
                    </p>

                    {(activeTask.jerry_report.affected_decision_ids.length > 0 ||
                      activeTask.jerry_report.affected_memory_ids.length > 0) && (
                      <div className="flex flex-wrap gap-1.5 border-t border-[#e5e7eb] pt-2">
                        {activeTask.jerry_report.affected_decision_ids.map((id) => {
                          const dec = (decisions ?? fallbackDecisions).find((d) => d.id === id);
                          return (
                            <span
                              key={id}
                              className="rounded-[4px] border border-[#fedf89] bg-[#fffaeb] px-1.5 py-0.5 text-[11px] font-medium text-[#b54708]"
                            >
                              {dec ? dec.title : id.slice(0, 8)}
                            </span>
                          );
                        })}
                        {activeTask.jerry_report.affected_memory_ids.map((id) => {
                          const mem = memories.find((m) => m.id === id);
                          return (
                            <span
                              key={id}
                              className="rounded-[4px] border border-[#e5e7eb] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#374151]"
                            >
                              {mem ? formatMemoryTitle(mem.title) : id.slice(0, 8)}
                            </span>
                          );
                        })}
                      </div>
                    )}

                    {activeTask.jerry_report.recommended_mitigations.length > 0 && (
                      <ul className="list-disc space-y-1 border-t border-[#e5e7eb] pl-4 pt-2 text-[12px] text-[#475467]">
                        {activeTask.jerry_report.recommended_mitigations.map((m, i) => (
                          <li key={i}>{cleanBandDisplay(m)}</li>
                        ))}
                      </ul>
                    )}

                    {activeTask.jerry_report.invalid_or_unrecognized_ids.length > 0 && (
                      <div className="rounded-[4px] border border-[#fedf89] bg-[#fffaeb] px-2 py-1 text-[11px] text-[#b54708]">
                        Filtered {activeTask.jerry_report.invalid_or_unrecognized_ids.length}{" "}
                        unverified ID(s).
                      </div>
                    )}
                  </div>
                )}
              </AgentReport>
            </div>

            {/* Terminal-Style Collapsible Communication Log Drawer */}
            {activeTask.timeline && activeTask.timeline.length > 0 && (
              <LogDrawer
                title="Inspect Agent Communication"
                countLabel={`${activeTask.timeline.length} messages`}
              >
                <div className="space-y-2.5">
                  {activeTask.timeline.map((msg) => (
                    <div key={msg.id} className="border-b border-[#374151] pb-2 last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-semibold text-[#93c5fd]">{msg.sender_name}</span>
                        <span className="text-[#9ca3af]">{formatDateTime(msg.inserted_at)}</span>
                      </div>
                      <pre className="mt-1 whitespace-pre-wrap break-words font-mono-tabular text-[11.5px] text-[#e5e7eb]">
                        {cleanBandDisplay(msg.content)}
                      </pre>
                    </div>
                  ))}
                </div>
              </LogDrawer>
            )}

            {/* Task History Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11.5px]">
              <div className="flex flex-wrap items-center gap-1.5">
                {tasks.length > 1 && (
                  <>
                    <span className="text-[#667085]">Runs:</span>
                    {tasks.slice(0, 5).map((t) => (
                      <button
                        key={t.task_id}
                        type="button"
                        onClick={() => setActiveTask(t)}
                        className={`filter-pill !min-h-[26px] !px-2 font-mono-tabular !text-[11px] ${
                          t.task_id === activeTask.task_id ? "active" : ""
                        }`}
                      >
                        {t.task_id.slice(0, 8)} · {t.status}
                      </button>
                    ))}
                  </>
                )}
              </div>

              {activeTask.status === "completed" && (
                <Link
                  href="/impact"
                  className="inline-flex items-center gap-1 font-medium text-[#202d45] hover:underline"
                >
                  Inspect Impact Atlas <ArrowRight size={12} />
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
