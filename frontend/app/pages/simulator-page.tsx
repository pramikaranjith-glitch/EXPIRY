"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Cell, Pie, PieChart, Tooltip } from "recharts";
import { CalendarClock, Play, ShieldAlert } from "lucide-react";
import { expiryApi } from "../lib/api";
import type { SimulationResponse } from "../lib/types";
import {
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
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
  { key: "valid", label: "Valid", color: "#627e58" },
  { key: "at_risk", label: "At Risk", color: "#b58a49" },
  { key: "expired", label: "Expired", color: "#a64f52" },
  { key: "superseded", label: "Superseded", color: "#92718f" },
  { key: "unverified", label: "Unverified", color: "#8b8085" },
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

  const { donutData, totalProjected, validPct } = useMemo(() => {
    if (!result) return { donutData: [], totalProjected: 0, validPct: 0 };
    const total = result.memories.length;
    const valid = result.counts.valid ?? 0;
    const pct = total > 0 ? Math.round((valid / total) * 100) : 0;
    const data = STATUS_META.map((s) => ({
      name: s.label,
      key: s.key,
      value: result.counts[s.key] ?? 0,
      color: s.color,
    })).filter((d) => d.value > 0);
    return { donutData: data, totalProjected: total, validPct: pct };
  }, [result]);

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Read-Only Temporal Projection"
        title="Time Simulator"
        subtitle="Preview how memory validity decays and which decisions drift into risk at any future date—without mutating the database."
        artworkSrc="/visuals/simulator-temporal-strata.png"
        artworkAlt="Receding translucent temporal strata showing validity transitions"
        actions={
          <button
            type="button"
            onClick={() => runSimulation(dateStr)}
            disabled={running}
            className="btn btn-primary"
          >
            <Play size={14} />
            {running ? "Projecting…" : "Run Projection"}
          </button>
        }
      />

      <ErrorBanner message={error} />

      {/* Horizon Control Bar */}
      <section className="surface-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
              Horizon Presets
            </span>
            {HORIZON_PRESETS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => selectHorizon(p.days)}
                className={`font-mono-tabular rounded-full px-3 py-1 text-[11.5px] font-medium transition ${
                  daysAhead === p.days
                    ? "bg-[#704553] text-white"
                    : "border border-[#ddd3cf] bg-[#faf7f4] text-[#62575e] hover:bg-[#eee6df]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono-tabular rounded-full border border-[#c6d6c0] bg-[#eef4ec] px-2.5 py-0.5 text-[10.5px] font-medium text-[#3f5838]">
              database_mutated: {result ? String(result.database_mutated) : "false"}
            </span>
            <div className="flex items-center gap-2">
              <CalendarClock size={15} className="text-[#704553]" />
              <span className="text-[11.5px] font-medium text-[#62575e]">Target Date</span>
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
                className="field-input !h-8 !w-auto font-mono-tabular font-semibold text-[#704553]"
              />
            </div>
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <span className="font-mono-tabular text-[11px] text-[#8b8085]">Today</span>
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
          <span className="font-mono-tabular shrink-0 text-[11.5px] font-semibold text-[#704553]">
            +{daysAhead}d · {formatShortDate(dateStr)}
          </span>
        </div>
      </section>

      {result && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[440px_minmax(0,1fr)]">
          {/* Left: Donut Health Gauge + Projected Decision Exposure */}
          <div className="space-y-4">
            <section className="surface-card overflow-hidden">
              <SectionHead
                title={`Projected Memory Health (${totalProjected})`}
                subtitle={`As of ${formatShortDate(result.future_date)}`}
              />
              <div className="grid grid-cols-1 items-center gap-4 p-4 sm:grid-cols-[180px_1fr]">
                <div className="relative mx-auto h-[170px] w-[170px]">
                  <PieChart width={170} height={170}>
                    <Pie
                      data={donutData.length ? donutData : [{ name: "Empty", value: 1, color: "#eee6df" }]}
                      dataKey="value"
                      cx={85}
                      cy={85}
                      innerRadius={52}
                      outerRadius={74}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {(donutData.length ? donutData : [{ color: "#eee6df" }]).map((entry, idx) => (
                        <Cell key={idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono-tabular text-[26px] font-semibold leading-none text-[#292229]">
                      {validPct}%
                    </span>
                    <span className="mt-1 text-[12px] text-[#6f646b]">Valid</span>
                  </div>
                </div>

                <div className="space-y-2">
                  {STATUS_META.map((s) => {
                    const count = result.counts[s.key] ?? 0;
                    const pct = totalProjected > 0 ? Math.round((count / totalProjected) * 100) : 0;
                    return (
                      <div
                        key={s.key}
                        className="flex items-center justify-between text-[12px]"
                      >
                        <span className="flex items-center gap-2 text-[#62575e]">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: s.color }}
                          />
                          {s.label}
                        </span>
                        <span className="font-mono-tabular font-medium text-[#292229]">
                          {count} <span className="text-[#8b8085]">({pct}%)</span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="surface-card overflow-hidden">
              <SectionHead
                title="Projected Decision Exposure"
                subtitle="Decisions driven at-risk by projected memory decay"
              />
              <div className="divide-y divide-[#ddd3cf]">
                {result.affected_decisions.map((d) => (
                  <div key={d.id} className="px-4 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-[#292229]">{d.title}</span>
                      <StatusPill value={d.status} />
                    </div>
                    {d.impacted_by && d.impacted_by.length > 0 && (
                      <div className="mt-1 flex items-start gap-1.5 text-[11px] text-[#8d682f]">
                        <ShieldAlert size={13} className="mt-0.5 shrink-0" />
                        <span>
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

          {/* Right: Projected Memory Transitions */}
          <section className="surface-card overflow-hidden">
            <SectionHead
              title={`Projected Transitions (${result.memories.length})`}
              subtitle="Per-memory validity score, age, and recommended action"
            />
            <div className="divide-y divide-[#ddd3cf]">
              {result.memories.map((m) => (
                <div
                  key={m.memory_id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill value={m.projected.status} />
                      <span className="font-medium text-[#292229]">{m.title}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[#8b8085]">
                      <span>Age: {m.projected.breakdown.age_days}d</span>
                      <span>·</span>
                      <span>Window: {m.projected.breakdown.interval_days}d</span>
                      <span>·</span>
                      <span>{m.projected.recommended_action}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono-tabular text-[18px] font-semibold text-[#292229]">
                      {m.projected.validity_score}%
                    </div>
                    <div className="font-mono-tabular text-[10px] text-[#8b8085]">
                      {m.projected.reason_codes[0]}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
