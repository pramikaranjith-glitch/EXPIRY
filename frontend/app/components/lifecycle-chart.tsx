"use client";

import React, { useMemo } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MemoryRecord } from "../lib/types";
import { SectionHead } from "./ui";

export function MemoryLifecyclePanel({ memories }: { memories: MemoryRecord[] }) {
  const { series, avgInterval, avgValidity } = useMemo(() => {
    const active = memories.filter((m) => m.status !== "superseded");
    const interval = active.length
      ? Math.round(
          active.reduce((acc, m) => acc + (m.revalidation_interval_days || 30), 0) / active.length
        )
      : 30;
    const validity = active.length
      ? Math.round(active.reduce((acc, m) => acc + (m.validity_score || 50), 0) / active.length)
      : 78;

    const pts = [
      { stage: "Formed", score: Math.min(100, validity + 8) },
      { stage: "Active", score: validity },
      { stage: "Due", score: Math.max(45, Math.round(validity * 0.82)) },
      { stage: "At Risk", score: 56 },
      { stage: "Expired", score: 32 },
    ];
    return { series: pts, avgInterval: interval, avgValidity: validity };
  }, [memories]);

  return (
    <div className="surface-card overflow-hidden">
      <SectionHead
        title="Memory Lifecycle"
        subtitle={`Projected decay · mean ${avgValidity}% / ${avgInterval}d window`}
      />
      <div className="px-3 pt-3">
        <div className="h-[140px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series} margin={{ top: 8, right: 10, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
              <XAxis
                dataKey="stage"
                tick={{ fontSize: 11.5, fill: "#475467" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[40, 75, 100]}
                tick={{ fontSize: 11, fill: "#667085" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#ffffff",
                  border: "1px solid #e5e7eb",
                  borderRadius: "6px",
                  fontSize: "12px",
                }}
              />
              <Area
                type="monotone"
                dataKey="score"
                name="Projected Validity %"
                stroke="#202d45"
                strokeWidth={2}
                fill="#dce4f8"
                fillOpacity={0.55}
                dot={{ r: 3.5, fill: "#f5e7a3", stroke: "#202d45", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-1 flex items-center justify-between border-t border-[#e5e7eb] py-2 text-[11.5px] font-medium text-[#667085]">
          <span>Valid ≥ 75</span>
          <span>At Risk 40–74</span>
          <span>Expired &lt; 40</span>
        </div>
      </div>
    </div>
  );
}
