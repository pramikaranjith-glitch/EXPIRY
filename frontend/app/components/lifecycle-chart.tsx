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
              <defs>
                <linearGradient id="lifecycleArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ad8793" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#ad8793" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#eee6df" vertical={false} />
              <XAxis
                dataKey="stage"
                tick={{ fontSize: 12, fill: "#584e55" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                domain={[0, 100]}
                ticks={[40, 75, 100]}
                tick={{ fontSize: 11.5, fill: "#6f646b" }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#fffcfa",
                  border: "1px solid #ddd3cf",
                  borderRadius: "6px",
                  fontSize: "13px",
                }}
              />
              <Area
                type="monotone"
                dataKey="score"
                name="Projected Validity %"
                stroke="#704553"
                strokeWidth={2.2}
                fill="url(#lifecycleArea)"
                dot={{ r: 4, fill: "#fffcfa", stroke: "#704553", strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-1 flex items-center justify-between border-t border-[#ddd3cf] py-2 text-[12px] font-medium text-[#6f646b]">
          <span>Valid ≥ 75</span>
          <span>At Risk 40–74</span>
          <span>Expired &lt; 40</span>
        </div>
      </div>
    </div>
  );
}
