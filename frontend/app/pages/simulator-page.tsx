"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Cell, Pie, PieChart, Tooltip } from "recharts";
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Play,
  ShieldAlert,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type { SimulationResponse } from "../lib/types";
import {
  DisclosureSection,
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  formatMemoryTitle,
  formatShortDate,
} from "../components/ui";

const HORIZON_PRESETS = [
  { label: "+14d", days: 14 },
  { label: "+30d", days: 30 },
  { label: "+60d", days: 60 },
  { label: "+90d", days: 90 },
  { label: "+180d", days: 180 },
  { label: "+365d", days: 365 },
];

const STATUS_META: Array<{ key: string; label: string; color: string }> = [
  { key: "valid", label: "Valid", color: "#4d6b45" },
  { key: "at_risk", label: "At Risk", color: "#8f6728" },
  { key: "expired", label: "Expired", color: "#923c40" },
  { key: "superseded", label: "Superseded", color: "#745171" },
  { key: "unverified", label: "Unverified", color: "#5e575f" },
];

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

export function SimulatorPage() {
  const [daysAhead, setDaysAhead] = useState(60);
  const [dateStr, setDateStr] = useState(() => addDaysIso(60));
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const runSimulation = useCallback(async (targetDate: string) => {
    setRunning(true);
    setError("");
    try {
      const iso = new Date(`${targetDate}T00:00:00Z`).toISOString();
      const res = await expiryApi.simulate(iso);
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Simulation failed.");
    } finally {
      setRunning(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const iso = new Date(`${dateStr}T00:00:00Z`).toISOString();
    expiryApi
      .simulate(iso)
      .then((res) => {
        if (active) setResult(res);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Simulation failed.");
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function selectHorizon(days: number) {
    setDaysAhead(days);
    const nextDate = addDaysIso(days);
    setDateStr(nextDate);
    runSimulation(nextDate);
  }

  const { donutData, totalProjected, validPct, expiringOrRiskMemories, exposedDecisions } =
    useMemo(() => {
      if (!result) {
        return {
          donutData: [],
          totalProjected: 0,
          validPct: 0,
          expiringOrRiskMemories: [],
          exposedDecisions: [],
        };
      }
      const total = result.memories.length;
      const valid = result.counts.valid ?? 0;
      const pct = total > 0 ? Math.round((valid / total) * 100) : 0;
      const data = STATUS_META.map((s) => ({
        name: s.label,
        key: s.key,
        value: result.counts[s.key] ?? 0,
        color: s.color,
      })).filter((d) => d.value > 0);
      const decaying = result.memories.filter(
        (m) => m.projected.status === "at_risk" || m.projected.status === "expired"
      );
      const exposed = result.affected_decisions.filter((d) => d.status === "at_risk");
      return {
        donutData: data,
        totalProjected: total,
        validPct: pct,
        expiringOrRiskMemories: decaying,
        exposedDecisions: exposed,
      };
    }, [result]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Read-Only Temporal Observatory"
        title="Time Simulator"
        subtitle="Select any future date to preview which memories will decay, which engineering decisions will become exposed, and what you should re-verify before then—without changing the database."
        artworkSrc="/visuals/simulator-temporal-strata.png"
        artworkAlt="Organic undulating horizon strata shifting gently over time"
        actions={
          <button
            type="button"
            onClick={() => runSimulation(dateStr)}
            disabled={running}
            className="btn btn-primary"
          >
            <Play size={18} />
            {running ? "Running Simulation…" : "Run Projection"}
          </button>
        }
        tutorial={{
          title: "How Time Simulator Works",
          whatItDoes:
            "Projects your memory decay curves onto any future date in read-only mode so nothing in PostgreSQL is altered.",
          whyItMatters:
            "Lets teams spot upcoming API expirations or deadline risks weeks in advance rather than after outages occur.",
          howToUse: [
            "Pick a preset horizon (+30d, +90d) or select a custom calendar date below.",
            "Click 'Run Projection' to inspect which claims cross At Risk or Expired thresholds.",
            "Use the actionable findings list to schedule proactive verification.",
          ],
          whatHappensNext:
            "All database records remain untouched (database_mutated: false); verify high-risk records in Memory Vault when ready.",
          nextStepLabel: "Continue to Trust Query",
          nextStepHref: "/trust",
        }}
      />

      <ErrorBanner message={error} />

      {/* Guided Horizon Selector */}
      <section className="interactive-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-[13.5px] font-semibold uppercase tracking-[0.1em] text-[#685c63]">
              Jump Ahead
            </span>
            {HORIZON_PRESETS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => selectHorizon(p.days)}
                className={`filter-pill font-mono-tabular !rounded-full ${
                  daysAhead === p.days ? "active" : ""
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono-tabular rounded-full border border-[#adc3a6] bg-[#edf4eb] px-3.5 py-1 text-[13px] font-semibold text-[#365030]">
              Read-only · database_mutated: {result ? String(result.database_mutated) : "false"}
            </span>
            <div className="flex items-center gap-2">
              <CalendarClock size={18} className="text-[#704553]" />
              <input
                aria-label="Projected target date"
                type="date"
                value={dateStr}
                onChange={(e) => {
                  setDateStr(e.target.value);
                  const diff = Math.max(
                    1,
                    Math.round((new Date(e.target.value).getTime() - Date.now()) / 86400000)
                  );
                  setDaysAhead(diff);
                }}
                className="field-input !w-auto font-mono-tabular font-semibold text-[#704553]"
              />
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <span className="font-mono-tabular text-[13.5px] font-medium text-[#685c63]">Today</span>
          <input
            type="range"
            min={1}
            max={365}
            value={Math.min(365, daysAhead)}
            onChange={(e) => {
              const d = Number(e.target.value);
              setDaysAhead(d);
              setDateStr(addDaysIso(d));
            }}
            onMouseUp={() => runSimulation(dateStr)}
            onTouchEnd={() => runSimulation(dateStr)}
            className="w-full accent-[#704553]"
          />
          <span className="font-mono-tabular shrink-0 text-[15px] font-semibold text-[#704553]">
            +{daysAhead}d · {formatShortDate(dateStr)}
          </span>
        </div>
      </section>

      {/* Action-First Findings Before Charts */}
      {result && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.25fr_1fr]">
            <section className="surface-card overflow-hidden">
              <SectionHead
                title={`Projected Expirations & Risks (${expiringOrRiskMemories.length})`}
                subtitle={`As of ${formatShortDate(result.future_date)}`}
                right={
                  <Link href="/vault" className="text-[14.5px] font-semibold text-[#704553] hover:underline">
                    Open Vault →
                  </Link>
                }
              />
              <div className="divide-y divide-[#d4c6bf]">
                {expiringOrRiskMemories.length === 0 ? (
                  <div className="flex flex-col items-center p-8 text-center">
                    <CheckCircle2 size={26} className="text-[#4d6b45]" />
                    <div className="mt-2.5 text-[17px] font-semibold text-[#261e25]">
                      No active memories cross At-Risk or Expired by {formatShortDate(result.future_date)}
                    </div>
                  </div>
                ) : (
                  expiringOrRiskMemories.map((m) => (
                    <div
                      key={m.memory_id}
                      className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <StatusPill value={m.projected.status} />
                          <Link
                            href={`/vault?memory=${encodeURIComponent(m.memory_id)}`}
                            className="text-[16.5px] font-semibold text-[#261e25] hover:text-[#704553]"
                          >
                            {formatMemoryTitle(m.title)}
                          </Link>
                        </div>
                        <p className="mt-1.5 text-[15px] text-[#534750]">
                          Recommended: {m.projected.recommended_action}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-[19px] font-semibold text-[#261e25]">
                        {m.projected.validity_score}%
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="surface-card overflow-hidden">
              <SectionHead
                title={`Projected Decision Exposure (${exposedDecisions.length})`}
                subtitle="Decisions affected if knowledge decays unverified"
                right={
                  <Link href="/impact" className="text-[14.5px] font-semibold text-[#704553] hover:underline">
                    Impact Atlas →
                  </Link>
                }
              />
              <div className="divide-y divide-[#d4c6bf]">
                {result.affected_decisions.map((d) => (
                  <div key={d.id} className="px-6 py-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[16.5px] font-semibold text-[#261e25]">{d.title}</span>
                      <StatusPill value={d.status} />
                    </div>
                    {d.impacted_by && d.impacted_by.length > 0 && (
                      <div className="mt-1.5 flex items-start gap-2 text-[14.5px] text-[#8f6728]">
                        <ShieldAlert size={16} className="mt-0.5 shrink-0" />
                        <span>
                          Driven by:{" "}
                          {d.impacted_by
                            .map((x) => x.replace(/^FICTIONAL DEMO:\s*/i, ""))
                            .join(", ")}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Progressive Disclosure: Donut Chart & Full Per-Memory Score Table */}
          <DisclosureSection
            title="View Technical Metrics & Lifecycle Breakdown"
            subtitle="Inspect the projected distribution chart, age vs. interval scores, and engine reason codes."
            badge={`${validPct}% projected valid`}
            icon={<BarChart3 size={20} />}
          >
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-[440px_minmax(0,1fr)]">
              <section className="surface-card overflow-hidden">
                <SectionHead
                  title={`Projected Memory Health (${totalProjected})`}
                  subtitle={`As of ${formatShortDate(result.future_date)}`}
                />
                <div className="grid grid-cols-1 items-center gap-4 p-5 sm:grid-cols-[180px_1fr]">
                  <div className="relative mx-auto h-[170px] w-[170px]">
                    <PieChart width={170} height={170}>
                      <Pie
                        data={
                          donutData.length
                            ? donutData
                            : [{ name: "Empty", value: 1, color: "#eee6df" }]
                        }
                        dataKey="value"
                        cx={85}
                        cy={85}
                        innerRadius={52}
                        outerRadius={74}
                        paddingAngle={2}
                        stroke="none"
                      >
                        {(donutData.length ? donutData : [{ color: "#eee6df" }]).map(
                          (entry, idx) => (
                            <Cell key={idx} fill={entry.color} />
                          )
                        )}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                      <span className="font-mono-tabular text-[26px] font-semibold leading-none text-[#261e25]">
                        {validPct}%
                      </span>
                      <span className="mt-1 text-[13px] text-[#685c63]">Valid</span>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {STATUS_META.map((s) => {
                      const count = result.counts[s.key] ?? 0;
                      const pct =
                        totalProjected > 0 ? Math.round((count / totalProjected) * 100) : 0;
                      return (
                        <div
                          key={s.key}
                          className="flex items-center justify-between text-[14.5px]"
                        >
                          <span className="flex items-center gap-2 text-[#534750]">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: s.color }}
                            />
                            {s.label}
                          </span>
                          <span className="font-mono-tabular font-semibold text-[#261e25]">
                            {count} <span className="text-[#685c63]">({pct}%)</span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>

              <section className="surface-card overflow-hidden">
                <SectionHead
                  title={`All Projected Memory States (${result.memories.length})`}
                  subtitle="Age, interval window, and score breakdown"
                />
                <div className="divide-y divide-[#d4c6bf]">
                  {result.memories.map((m) => (
                    <div
                      key={m.memory_id}
                      className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill value={m.projected.status} />
                          <span className="text-[15.5px] font-semibold text-[#261e25]">
                            {formatMemoryTitle(m.title)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[13.5px] text-[#685c63]">
                          <span>Age: {m.projected.breakdown.age_days}d</span>
                          <span>·</span>
                          <span>Window: {m.projected.breakdown.interval_days}d</span>
                          <span>·</span>
                          <span>{m.projected.reason_codes[0]}</span>
                        </div>
                      </div>
                      <div className="font-mono-tabular text-[20px] font-semibold text-[#261e25]">
                        {m.projected.validity_score}%
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </DisclosureSection>

          <div className="flex justify-end">
            <Link href="/trust" className="btn btn-sm">
              Next: Ask Trust Query <ArrowRight size={15} />
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
