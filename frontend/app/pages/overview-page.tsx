"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FlaskConical, Plus, ShieldAlert } from "lucide-react";
import { expiryApi } from "../lib/api";
import type { DashboardResponse, GraphResponse, MemoryRecord } from "../lib/types";
import { MemoryLifecyclePanel } from "../components/lifecycle-chart";
import { OverviewCortex } from "../components/overview-cortex";
import { useAppHealth } from "../components/shell";
import {
  ErrorBanner,
  SectionHead,
  StatusPill,
  formatDateTime,
  formatDaysDelta,
  formatShortDate,
} from "../components/ui";

const HEALTH_ORDER = ["valid", "at_risk", "expired", "superseded", "unverified"];
const HEALTH_COLORS: Record<string, string> = {
  valid: "#627e58",
  at_risk: "#b58a49",
  expired: "#a64f52",
  superseded: "#92718f",
  unverified: "#8b8085",
};

export function OverviewPage() {
  const { refreshHealth } = useAppHealth();
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [graph, setGraph] = useState<GraphResponse>({ nodes: [], edges: [] });
  const [error, setError] = useState("");
  const [backfilling, setBackfilling] = useState(false);
  const [validatingId, setValidatingId] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [dash, mems, grp] = await Promise.all([
        expiryApi.dashboard(),
        expiryApi.memories(200),
        expiryApi.graph(),
      ]);
      setDashboard(dash);
      setMemories(mems.items || []);
      setGraph(grp);
      await refreshHealth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load EXPIRY overview.");
    }
  }, [refreshHealth]);

  useEffect(() => {
    let active = true;
    Promise.all([expiryApi.dashboard(), expiryApi.memories(200), expiryApi.graph()])
      .then(([dash, mems, grp]) => {
        if (!active) return;
        setDashboard(dash);
        setMemories(mems.items || []);
        setGraph(grp);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load EXPIRY overview.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleBackfill() {
    setBackfilling(true);
    try {
      await expiryApi.backfillDemo();
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dependency backfill failed.");
    } finally {
      setBackfilling(false);
    }
  }

  async function handleQuickValidate(id: string) {
    setValidatingId(id);
    try {
      await expiryApi.validateMemory(id, "success", "Verified from Overview attention queue");
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Validation failed.");
    } finally {
      setValidatingId(null);
    }
  }

  const counts = dashboard?.status_distribution || {};
  const totalMemories = dashboard?.memory_count ?? memories.length;
  const validCount = counts.valid ?? 0;
  const riskCount = counts.at_risk ?? 0;
  const expiredOrSuperseded = (counts.expired ?? 0) + (counts.superseded ?? 0);
  const pctOf = (n: number) => (totalMemories > 0 ? `${Math.round((n / totalMemories) * 100)}%` : "0%");

  const attentionQueue = memories.filter((m) => m.status && m.status !== "valid");
  const upcoming = dashboard?.upcoming_verifications || [];
  const activity = dashboard?.recent_activity || [];

  return (
    <div className="space-y-3">
      {/* Compact Balanced Hero (~265px, 58% content / 42% uncropped artwork) */}
      <section className="overview-hero">
        <div className="overview-hero-copy">
          <h1 className="overview-hero-title">
            Even knowledge
            <br />
            has an <em>expiry date.</em>
          </h1>
          <p className="overview-hero-sub">
            Track, verify, and evolve what your agent knows with Hindsight-powered learning.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/add-memory" className="btn btn-primary">
              <Plus size={16} />
              Add Memory
            </Link>
            <Link href="/demo" className="btn">
              <FlaskConical size={16} className="text-[#704553]" />
              Run Demo Story
            </Link>
          </div>
        </div>

        <div className="overview-hero-art">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/visuals/hero-neural-palimpsest.png"
            alt="Translucent archival memory layers intersected by microscopic neural filaments"
          />
        </div>
      </section>

      <ErrorBanner message={error} />

      {/* 6-Column Analytical Metric Instrument */}
      <section className="kpi-strip" aria-label="Memory Health Metrics">
        <div className="kpi-cell">
          <div className="kpi-label">Total Memories</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{totalMemories}</span>
            <span className="kpi-meta">{Object.keys(dashboard?.category_distribution || {}).length} cats</span>
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">
            <span>Valid</span>
            <span className="h-2 w-2 rounded-full bg-[#627e58]" />
          </div>
          <div className="kpi-value-row">
            <span className="kpi-value text-[#4c6744]">{validCount}</span>
            <span className="kpi-meta">{pctOf(validCount)}</span>
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">
            <span>At Risk</span>
            <span className="h-2 w-2 rounded-full bg-[#b58a49]" />
          </div>
          <div className="kpi-value-row">
            <span className="kpi-value text-[#8d682f]">{riskCount}</span>
            <span className="kpi-meta">{pctOf(riskCount)}</span>
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">
            <span>Expired &amp; Superseded</span>
            <span className="h-2 w-2 rounded-full bg-[#a64f52]" />
          </div>
          <div className="kpi-value-row">
            <span className="kpi-value text-[#8b3f42]">{expiredOrSuperseded}</span>
            <span className="kpi-meta">{pctOf(expiredOrSuperseded)}</span>
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Decisions</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{dashboard?.decision_count ?? 0}</span>
            <span className="kpi-meta">tracked</span>
          </div>
        </div>
        <div className="kpi-cell">
          <div className="kpi-label">Dependencies</div>
          <div className="kpi-value-row">
            <span className="kpi-value">{graph.edges.length}</span>
            <span className="kpi-meta">verified</span>
          </div>
        </div>
      </section>

      {/* Main Grid: Knowledge Cortex + Right Stack */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,2.15fr)_360px]">
        <OverviewCortex
          nodes={graph.nodes}
          edges={graph.edges}
          onBackfill={handleBackfill}
          backfilling={backfilling}
        />

        <aside className="flex flex-col gap-4">
          <MemoryLifecyclePanel memories={memories} />

          <div className="surface-card flex flex-1 flex-col overflow-hidden">
            <SectionHead
              title={`Priority Attention Queue (${attentionQueue.length})`}
              right={
                <Link
                  href="/vault"
                  className="text-[13px] font-medium text-[#704553] hover:underline"
                >
                  View all
                </Link>
              }
            />
            <div className="flex-1 divide-y divide-[#ddd3cf]">
              {attentionQueue.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-6 text-center">
                  <CheckCircle2 size={20} className="text-[#56734d]" />
                  <div className="mt-2 text-[14px] font-medium text-[#292229]">
                    No records require attention
                  </div>
                  <div className="mt-1 text-[13px] text-[#6f646b]">
                    All active memories are verified.
                  </div>
                </div>
              ) : (
                attentionQueue.slice(0, 4).map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[#faf7f4]"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/vault?memory=${encodeURIComponent(m.id)}`}
                        className="block truncate text-[14px] font-medium text-[#292229] hover:text-[#704553]"
                      >
                        {m.title}
                      </Link>
                      <div className="mt-1 flex items-center gap-2">
                        <StatusPill value={m.status} />
                        <span className="text-[12.5px] text-[#6f646b]">{m.category}</span>
                      </div>
                    </div>
                    {m.status !== "superseded" && (
                      <button
                        type="button"
                        disabled={validatingId === m.id}
                        onClick={() => handleQuickValidate(m.id)}
                        className="btn btn-sm shrink-0"
                      >
                        {validatingId === m.id ? "…" : "Verify"}
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </section>

      {/* Bottom 3-Column Observatory Row */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="surface-card overflow-hidden">
          <SectionHead title="Knowledge Health" subtitle="PostgreSQL status distribution" />
          <div className="space-y-3 p-4">
            {totalMemories === 0 ? (
              <div className="py-3 text-center text-[14px] text-[#6f646b]">No memories yet.</div>
            ) : (
              HEALTH_ORDER.filter((k) => (counts[k] ?? 0) > 0 || k === "valid").map((status) => {
                const count = counts[status] ?? 0;
                const pct = totalMemories > 0 ? Math.round((count / totalMemories) * 100) : 0;
                return (
                  <div
                    key={status}
                    className="grid grid-cols-[105px_1fr_42px] items-center gap-3 text-[13.5px]"
                  >
                    <span className="capitalize text-[#584e55]">{status.replace(/_/g, " ")}</span>
                    <div className="h-2.5 overflow-hidden rounded-full bg-[#eee6df]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: HEALTH_COLORS[status] || "#ad8793",
                        }}
                      />
                    </div>
                    <span className="font-mono-tabular text-right text-[13px] font-semibold text-[#292229]">
                      {count}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="surface-card overflow-hidden">
          <SectionHead
            title="Verification Schedule"
            subtitle="Upcoming revalidation dates"
            right={
              <Link href="/learning" className="text-[13px] font-medium text-[#704553] hover:underline">
                Policies
              </Link>
            }
          />
          <div className="divide-y divide-[#ddd3cf]">
            {upcoming.length === 0 ? (
              <div className="px-4 py-6 text-center text-[14px] text-[#6f646b]">
                No upcoming verifications scheduled.
              </div>
            ) : (
              upcoming.slice(0, 4).map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <Link
                      href={`/vault?memory=${encodeURIComponent(item.id)}`}
                      className="block truncate text-[14px] font-medium text-[#292229] hover:text-[#704553]"
                    >
                      {item.title}
                    </Link>
                    <div className="text-[12.5px] text-[#6f646b]">
                      {formatShortDate(item.next_verification)}
                    </div>
                  </div>
                  <span className="font-mono-tabular shrink-0 rounded-md border border-[#ddd3cf] bg-[#faf7f4] px-2.5 py-1 text-[12px] font-medium text-[#584e55]">
                    {formatDaysDelta(item.next_verification)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="surface-card overflow-hidden">
          <SectionHead
            title="Recent Activity"
            subtitle="Validation & contradiction events"
            right={
              <Link
                href="/evidence"
                className="inline-flex items-center gap-1 text-[13px] font-medium text-[#704553] hover:underline"
              >
                Evidence
                <ArrowRight size={13} />
              </Link>
            }
          />
          <div className="divide-y divide-[#ddd3cf]">
            {activity.length === 0 ? (
              <div className="flex flex-col items-center px-4 py-6 text-center">
                <ShieldAlert size={18} className="text-[#ad8793]" />
                <div className="mt-1.5 text-[14px] text-[#6f646b]">No events recorded yet.</div>
              </div>
            ) : (
              activity.slice(0, 4).map((evt) => (
                <div key={evt.id} className="px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <StatusPill value={evt.validation_outcome} />
                    <span className="font-mono-tabular text-[12px] text-[#6f646b]">
                      {formatDateTime(evt.timestamp)}
                    </span>
                  </div>
                  <div className="mt-1.5 truncate text-[13.5px] text-[#584e55]">
                    {evt.reason || `${evt.previous_status || "—"} → ${evt.resulting_status}`}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
