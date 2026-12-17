"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  Brain,
  CheckCircle2,
  Database,
  GitBranch,
  Layers,
  RefreshCw,
  Server,
  Wrench,
} from "lucide-react";
import { API, expiryApi } from "../lib/api";
import type { BandStatusResponse, DashboardResponse, HealthResponse, MemoryRecord } from "../lib/types";
import { useAppHealth } from "../components/shell";
import {
  DisclosureSection,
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

  const coreReady = Boolean(health && health.database === "reachable" && health.hindsight?.reachable);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Connectivity & Recovery"
        title="System Status"
        subtitle="Check whether FastAPI, PostgreSQL, Hindsight Cloud, and Band.ai agents are connected—with clear steps to resolve anything offline or out of sync."
        artworkSrc="/visuals/status-equilibrium-fibers.png"
        artworkAlt="Equilibrated interwoven neural network with plum and sage nodes"
        actions={
          <>
            {pendingOrFailed.length > 0 && (
              <button
                type="button"
                onClick={syncPending}
                disabled={syncingAll}
                className="btn btn-primary"
              >
                <RefreshCw size={17} className={syncingAll ? "animate-spin" : ""} />
                Sync {pendingOrFailed.length} Pending to Hindsight
              </button>
            )}
            <button type="button" onClick={refresh} disabled={loading} className="btn">
              <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
              Refresh Health Checks
            </button>
          </>
        }
        tutorial={{
          title: "How System Status Works",
          whatItDoes:
            "Queries live server connectivity to PostgreSQL, Hindsight Cloud, and the Band.ai Tom & Jerry agent room.",
          whyItMatters:
            "Even if Hindsight or Band is temporarily unavailable, EXPIRY's PostgreSQL validation rules remain reliable—and this screen helps you catch up sync once restored.",
          howToUse: [
            "Review the plain-English Connection Health summary below.",
            "If any memories are pending sync or an agent is offline, follow the recommended recovery action.",
            "Expand Detailed Technical Diagnostics for architecture, agent handles, and raw timestamps.",
          ],
          whatHappensNext:
            "Once all services show Connected / Online, every workflow across Overview, Evidence Centre, and Trust Query operates end-to-end.",
          nextStepLabel: "Return to Overview",
          nextStepHref: "/",
        }}
      />

      <ErrorBanner message={error} />
      <SuccessBanner message={feedback} />

      {/* Action-First Plain-English Health Banner */}
      <section className="interactive-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <CheckCircle2
              size={26}
              className={`mt-0.5 shrink-0 ${coreReady ? "text-[#4d6b45]" : "text-[#8f6728]"}`}
            />
            <div>
              <h2 className="editorial-section-title">
                {loading
                  ? "Checking EXPIRY connectivity…"
                  : coreReady
                  ? "Core Intelligence Systems Connected"
                  : "Connectivity Attention Needed"}
              </h2>
              <p className="mt-1.5 text-[16px] text-[#534750]">
                {coreReady
                  ? `PostgreSQL holds ${dashboard?.memory_count ?? 0} memories across ${dashboard?.decision_count ?? 0} decisions, and ${syncedCount}/${memories.length} memories are synchronized with Hindsight Cloud.`
                  : "Deterministic PostgreSQL checks remain operational. Use the recovery actions below if backend, Hindsight, or Band services need attention."}
              </p>
            </div>
          </div>

          <StatusPill value={coreReady ? "healthy" : health ? "degraded" : "offline"} />
        </div>

        {/* Service Summary Grid */}
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[16px] font-semibold text-[#261e25]">
                <Database size={18} className="text-[#704553]" /> Authoritative Database
              </span>
              <StatusPill value={health?.database === "reachable" ? "online" : "offline"} />
            </div>
            <p className="mt-2.5 text-[15px] text-[#534750]">
              {health?.database === "reachable"
                ? `${dashboard?.memory_count ?? 0} memories and ${dashboard?.dependency_count ?? 0} dependencies ready.`
                : "Cannot reach PostgreSQL via FastAPI. Verify DATABASE_URL and restart the backend service."}
            </p>
          </div>

          <div className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[16px] font-semibold text-[#261e25]">
                <Brain size={18} className="text-[#704553]" /> Hindsight Cloud Memory
              </span>
              <StatusPill value={health?.hindsight?.reachable ? "connected" : "offline"} />
            </div>
            <p className="mt-2.5 text-[15px] text-[#534750]">
              {health?.hindsight?.reachable
                ? `${syncedCount} of ${memories.length} memories synchronized.`
                : health?.hindsight?.error ||
                  "Check HINDSIGHT_API_KEY and network connectivity on the backend server."}
            </p>
            {pendingOrFailed.length > 0 && (
              <button
                type="button"
                onClick={syncPending}
                disabled={syncingAll}
                className="btn btn-sm mt-3"
              >
                Sync {pendingOrFailed.length} Pending Now
              </button>
            )}
          </div>

          <div className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-5">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2 text-[16px] font-semibold text-[#261e25]">
                <Bot size={18} className="text-[#704553]" /> Band.ai Agents (Tom &amp; Jerry)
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
            <p className="mt-2.5 text-[15px] text-[#534750]">
              {bandStatus?.reachable
                ? "Tom and Jerry are reachable for live multi-agent reviews in Evidence Centre."
                : bandStatus?.error ||
                  "Ensure BAND_API_KEY is configured and the local agent runner for @pramikaranjith/tom & @pramikaranjith/jerry is active."}
            </p>
            <Link href="/evidence#collaboration" className="btn btn-sm mt-3">
              Open Collaboration Panel <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </section>

      {/* Progressive Disclosure: Detailed Technical Diagnostics */}
      <DisclosureSection
        title="View Detailed Technical Diagnostics"
        subtitle="Inspect service endpoints, agent handle statuses, system architecture, and live validation logs."
        badge={health ? `API v${health.version}` : "Offline"}
        icon={<Wrench size={20} />}
      >
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="surface-card p-4">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[#534750]">
                <Server size={16} className="text-[#704553]" /> FastAPI
              </div>
              <div className="mt-2.5">
                <StatusPill value={health ? "online" : "offline"} />
              </div>
              <div className="font-mono-tabular mt-2.5 text-[13px] text-[#685c63]">
                {health ? `v${health.version} · ${API}` : "Unreachable"}
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[#534750]">
                <Database size={16} className="text-[#704553]" /> PostgreSQL
              </div>
              <div className="mt-2.5">
                <StatusPill value={health?.database === "reachable" ? "online" : "offline"} />
              </div>
              <div className="font-mono-tabular mt-2.5 text-[13px] text-[#685c63]">
                {dashboard?.memory_count ?? 0} memories · {dashboard?.decision_count ?? 0} decisions
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[#534750]">
                <Brain size={16} className="text-[#704553]" /> Hindsight
              </div>
              <div className="mt-2.5">
                <StatusPill value={health?.hindsight?.reachable ? "connected" : "offline"} />
              </div>
              <div className="font-mono-tabular mt-2.5 text-[13px] text-[#685c63]">
                {health?.hindsight?.error || `${syncedCount}/${memories.length} synced`}
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[#534750]">
                <GitBranch size={16} className="text-[#704553]" /> Dependency Engine
              </div>
              <div className="mt-2.5">
                <StatusPill value={dashboard ? "healthy" : "offline"} />
              </div>
              <div className="font-mono-tabular mt-2.5 text-[13px] text-[#685c63]">
                {dashboard?.dependency_count ?? 0} verified links
              </div>
            </div>

            <div className="surface-card p-4">
              <div className="flex items-center gap-2 text-[14.5px] font-semibold text-[#534750]">
                <Activity size={16} className="text-[#704553]" /> Learning Engine
              </div>
              <div className="mt-2.5">
                <StatusPill value={dashboard ? "healthy" : "offline"} />
              </div>
              <div className="font-mono-tabular mt-2.5 text-[13px] text-[#685c63]">
                {dashboard?.learning_profiles ?? 0} adaptive profiles
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4">
            <div className="text-[14px] font-semibold text-[#261e25]">Band.ai Peer Diagnostics</div>
            <div className="mt-2 flex flex-wrap items-center gap-5 text-[14px] text-[#534750]">
              {(bandStatus?.agents || []).map((a) => (
                <span key={a.handle} className="font-mono-tabular">
                  {a.handle}: {a.online ? "online" : a.found ? "offline" : "not checked"}
                </span>
              ))}
              {bandStatus?.error && <span className="text-[#923c40]">{bandStatus.error}</span>}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <section className="surface-card overflow-hidden">
              <SectionHead
                title="System Architecture"
                subtitle="Dual-plane verification & Hindsight experience loop"
              />
              <div className="p-5">
                <div className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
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
                          <ArrowRight size={16} className="mx-auto hidden text-[#ad8793] sm:block" />
                        )}
                        <div className="rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-3.5 text-center">
                          <Icon size={18} className="mx-auto text-[#704553]" />
                          <div className="mt-2 text-[14.5px] font-semibold text-[#261e25]">
                            {node.title}
                          </div>
                          <div className="text-[13px] text-[#685c63]">{node.sub}</div>
                        </div>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="surface-card overflow-hidden">
              <SectionHead
                title="Recent System Activity"
                subtitle="Live PostgreSQL validation & supersession events"
              />
              <div className="max-h-64 divide-y divide-[#d4c6bf] overflow-y-auto">
                {(dashboard?.recent_activity || []).length === 0 ? (
                  <div className="p-8 text-center text-[15px] text-[#685c63]">
                    No validation or supersession activity recorded yet.
                  </div>
                ) : (
                  (dashboard?.recent_activity || []).map((evt) => (
                    <div
                      key={evt.id}
                      className="flex items-center justify-between gap-2 px-5 py-3 text-[14.5px]"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <StatusPill value={evt.validation_outcome} />
                          <span className="truncate text-[#261e25]">
                            {evt.reason || `${evt.previous_status} → ${evt.resulting_status}`}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono-tabular shrink-0 text-[13px] text-[#685c63]">
                        {formatDateTime(evt.timestamp)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </DisclosureSection>
    </div>
  );
}
