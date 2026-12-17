"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  Bot,
  Brain,
  Database,
  GitBranch,
  Layers,
  RefreshCw,
  Server,
} from "lucide-react";
import { API, expiryApi } from "../lib/api";
import type { BandStatusResponse, DashboardResponse, HealthResponse, MemoryRecord } from "../lib/types";
import { useAppHealth } from "../components/shell";
import {
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  SuccessBanner,
  formatDateTime,
} from "../components/ui";

export function StatusPage() {
  const { refreshHealth } = useAppHealth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [bandStatus, setBandStatus] = useState<BandStatusResponse | null>(null);
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncingAll, setSyncingAll] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [h, d, m, b] = await Promise.all([
        expiryApi.health(),
        expiryApi.dashboard(),
        expiryApi.memories(200),
        expiryApi.bandStatus().catch(() => null),
      ]);
      setHealth(h);
      setDashboard(d);
      setMemories(m.items || []);
      setBandStatus(b);
      await refreshHealth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to reach EXPIRY backend.");
    } finally {
      setLoading(false);
    }
  }, [refreshHealth]);

  useEffect(() => {
    let active = true;
    Promise.all([
      expiryApi.health(),
      expiryApi.dashboard(),
      expiryApi.memories(200),
      expiryApi.bandStatus().catch(() => null),
    ])
      .then(([h, d, m, b]) => {
        if (!active) return;
        setHealth(h);
        setDashboard(d);
        setMemories(m.items || []);
        setBandStatus(b);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to reach EXPIRY backend.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const syncedCount = memories.filter((m) => m.sync_status === "synced").length;
  const pendingOrFailed = memories.filter((m) => m.sync_status !== "synced");

  async function syncPending() {
    setSyncingAll(true);
    setError("");
    setFeedback("");
    try {
      let ok = 0;
      for (const m of pendingOrFailed) {
        await expiryApi.syncMemory(m.id);
        ok += 1;
      }
      setFeedback(`Synchronized ${ok} ${ok === 1 ? "memory" : "memories"} with Hindsight.`);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hindsight synchronization error.");
    } finally {
      setSyncingAll(false);
    }
  }

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Infrastructure Observatory"
        title="System Status"
        subtitle="Monitor live connectivity, authoritative storage telemetry, and Hindsight synchronization health."
        artworkSrc="/visuals/vault-archival-layers.png"
        actions={
          <div className="flex gap-2">
            {pendingOrFailed.length > 0 && (
              <button
                type="button"
                onClick={syncPending}
                disabled={syncingAll}
                className="btn btn-primary"
              >
                <RefreshCw size={14} className={syncingAll ? "animate-spin" : ""} />
                Sync {pendingOrFailed.length} Pending
              </button>
            )}
            <button type="button" onClick={refresh} disabled={loading} className="btn">
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Refresh Checks
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />
      <SuccessBanner message={feedback} />

      {/* 5-Column Service Health Cards */}
      <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-[#584e55]">
            <span className="flex items-center gap-1.5">
              <Server size={15} className="text-[#704553]" /> FastAPI
            </span>
          </div>
          <div className="mt-3">
            <StatusPill value={health ? "online" : "offline"} />
          </div>
          <div className="font-mono-tabular mt-3 text-[12.5px] text-[#6f646b]">
            {health ? `v${health.version} · ${API}` : "Unreachable"}
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-[#584e55]">
            <span className="flex items-center gap-1.5">
              <Database size={15} className="text-[#704553]" /> PostgreSQL
            </span>
          </div>
          <div className="mt-3">
            <StatusPill value={health?.database === "reachable" ? "online" : "offline"} />
          </div>
          <div className="font-mono-tabular mt-3 text-[12.5px] text-[#6f646b]">
            {dashboard?.memory_count ?? 0} memories · {dashboard?.decision_count ?? 0} decisions
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-[#584e55]">
            <span className="flex items-center gap-1.5">
              <Brain size={15} className="text-[#704553]" /> Hindsight
            </span>
          </div>
          <div className="mt-3">
            <StatusPill value={health?.hindsight?.reachable ? "connected" : "offline"} />
          </div>
          <div className="font-mono-tabular mt-3 text-[12.5px] text-[#6f646b]">
            {health?.hindsight?.error || `${syncedCount}/${memories.length} synced`}
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-[#584e55]">
            <span className="flex items-center gap-1.5">
              <GitBranch size={15} className="text-[#704553]" /> Dependency Engine
            </span>
          </div>
          <div className="mt-3">
            <StatusPill value={dashboard ? "healthy" : "offline"} />
          </div>
          <div className="font-mono-tabular mt-3 text-[12.5px] text-[#6f646b]">
            {dashboard?.dependency_count ?? 0} verified links
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="flex items-center justify-between text-[13px] font-medium text-[#584e55]">
            <span className="flex items-center gap-1.5">
              <Activity size={15} className="text-[#704553]" /> Learning Engine
            </span>
          </div>
          <div className="mt-3">
            <StatusPill value={dashboard ? "healthy" : "offline"} />
          </div>
          <div className="font-mono-tabular mt-3 text-[12.5px] text-[#6f646b]">
            {dashboard?.learning_profiles ?? 0} adaptive profiles
          </div>
        </div>

        <div className="surface-card p-4 sm:col-span-2 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[13px] font-medium text-[#584e55]">
              <Bot size={15} className="text-[#704553]" /> Band.ai Multi-Agent Bridge
            </span>
            <StatusPill
              value={
                bandStatus?.reachable
                  ? "connected"
                  : bandStatus?.configured
                  ? "degraded"
                  : "unverified"
              }
            />
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[12.5px] text-[#6f646b]">
            {(bandStatus?.agents || []).map((a) => (
              <span key={a.handle} className="font-mono-tabular">
                {a.handle}: {a.online ? "online" : a.found ? "offline" : "not checked"}
              </span>
            ))}
            {bandStatus?.error && <span className="text-[#9b4447]">{bandStatus.error}</span>}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column Split: System Architecture + Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="surface-card overflow-hidden">
          <SectionHead
            title="System Architecture"
            subtitle="Dual-plane verification & Hindsight experience loop"
          />
          <div className="p-5">
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
              {[
                { title: "EXPIRY UI", sub: "Next.js 16", icon: Layers },
                { title: "API Layer", sub: "FastAPI 0.2", icon: Server },
                { title: "PostgreSQL", sub: "Authoritative DB", icon: Database },
                { title: "Hindsight", sub: "Cloud Memory", icon: Brain },
              ].map((node, idx) => {
                const Icon = node.icon;
                return (
                  <React.Fragment key={node.title}>
                    {idx > 0 && (
                      <ArrowRight size={15} className="mx-auto hidden text-[#ad8793] sm:block" />
                    )}
                    <div className="rounded-lg border border-[#ddd3cf] bg-[#faf7f4] p-3 text-center">
                      <Icon size={16} className="mx-auto text-[#704553]" />
                      <div className="mt-1.5 text-[12px] font-semibold text-[#292229]">
                        {node.title}
                      </div>
                      <div className="text-[10.5px] text-[#8b8085]">{node.sub}</div>
                    </div>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </section>

        <section className="surface-card overflow-hidden">
          <SectionHead
            title="Recent Activity"
            subtitle="Live PostgreSQL validation & supersession events"
          />
          <div className="max-h-60 divide-y divide-[#ddd3cf] overflow-y-auto">
            {(dashboard?.recent_activity || []).length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#8b8085]">
                No validation or supersession activity recorded yet.
              </div>
            ) : (
              (dashboard?.recent_activity || []).map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-[12px]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusPill value={evt.validation_outcome} />
                      <span className="truncate text-[#292229]">
                        {evt.reason || `${evt.previous_status} → ${evt.resulting_status}`}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-tabular shrink-0 text-[10.5px] text-[#8b8085]">
                    {formatDateTime(evt.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
