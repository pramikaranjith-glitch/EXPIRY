"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, GitBranch, RefreshCw } from "lucide-react";
import type { GraphEdge, GraphNode } from "../lib/types";
import { StatusPill } from "./ui";

const STATUS_COLOR: Record<string, string> = {
  valid: "#56734d",
  at_risk: "#9d7434",
  expired: "#9b4447",
  superseded: "#7f5d7c",
  unverified: "#6f6970",
  active: "#704553",
};

interface PositionedNode extends GraphNode {
  x: number;
  y: number;
  isFocal?: boolean;
}

export function OverviewCortex({
  nodes,
  edges,
  onBackfill,
  backfilling,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  onBackfill?: () => void;
  backfilling?: boolean;
}) {
  const [filter, setFilter] = useState<"all" | "memory" | "decision" | "connected">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const degreeMap = useMemo(() => {
    const counts = new Map<string, number>();
    edges.forEach((e) => {
      counts.set(e.source, (counts.get(e.source) || 0) + 1);
      counts.set(e.target, (counts.get(e.target) || 0) + 1);
    });
    return counts;
  }, [edges]);

  const visibleNodes = useMemo(() => {
    if (filter === "all") return nodes;
    if (filter === "connected") return nodes.filter((n) => (degreeMap.get(n.id) || 0) > 0);
    return nodes.filter((n) => n.type === filter);
  }, [nodes, filter, degreeMap]);

  const positioned = useMemo<PositionedNode[]>(() => {
    const height = 380;
    const cx = 495;
    const cy = 190;

    const memories = visibleNodes.filter((n) => n.type === "memory");
    const decisions = visibleNodes.filter((n) => n.type === "decision");

    const focal =
      memories.slice().sort((a, b) => (degreeMap.get(b.id) || 0) - (degreeMap.get(a.id) || 0))[0] ||
      null;

    const result: PositionedNode[] = [];

    if (focal && visibleNodes.length > 2) {
      result.push({ ...focal, x: cx, y: cy, isFocal: true });
      const otherMemories = memories.filter((m) => m.id !== focal.id);

      otherMemories.forEach((m, idx) => {
        const count = otherMemories.length;
        const t = count === 1 ? 0.5 : idx / (count - 1);
        const y = 70 + t * (height - 140);
        const x = 282 + Math.sin(t * Math.PI) * -14;
        result.push({ ...m, x, y });
      });

      decisions.forEach((d, idx) => {
        const count = decisions.length;
        const t = count === 1 ? 0.5 : idx / (count - 1);
        const y = 46 + t * (height - 92);
        const x = 705 + Math.sin(t * Math.PI) * 16;
        result.push({ ...d, x, y });
      });
    } else {
      visibleNodes.forEach((n, idx) => {
        const count = visibleNodes.length;
        const t = count === 1 ? 0.5 : idx / (count - 1);
        result.push({ ...n, x: n.type === "decision" ? 640 : 300, y: 70 + t * 240 });
      });
    }

    return result;
  }, [visibleNodes, degreeMap]);

  const posMap = useMemo(() => new Map(positioned.map((n) => [n.id, n])), [positioned]);

  const visibleEdges = useMemo(
    () => edges.filter((e) => posMap.has(e.source) && posMap.has(e.target)),
    [edges, posMap]
  );

  const activeFocusId =
    hoveredId || selectedId || positioned.find((n) => n.isFocal)?.id || positioned[0]?.id || null;
  const activeNode = nodes.find((n) => n.id === activeFocusId) || null;

  const connectedStats = useMemo(() => {
    const ids = new Set<string>();
    let incoming = 0;
    let outgoing = 0;
    if (activeFocusId) {
      ids.add(activeFocusId);
      edges.forEach((e) => {
        if (e.source === activeFocusId) {
          ids.add(e.target);
          outgoing += 1;
        }
        if (e.target === activeFocusId) {
          ids.add(e.source);
          incoming += 1;
        }
      });
    }
    return { ids, incoming, outgoing };
  }, [edges, activeFocusId]);

  const memoryCount = nodes.filter((n) => n.type === "memory").length;
  const decisionCount = nodes.filter((n) => n.type === "decision").length;

  return (
    <div className="surface-card overflow-hidden">
      <div className="section-header flex-wrap">
        <div>
          <div className="section-title">Cognitive Knowledge Cortex</div>
          <div className="section-subtitle">
            {memoryCount} memories · {decisionCount} decisions · {edges.length} dependency{" "}
            {edges.length === 1 ? "relationship" : "relationships"}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", "All"],
              ["memory", "Memories"],
              ["decision", "Decisions"],
              ["connected", "Connected"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md px-3 py-1.5 text-[13px] font-medium transition ${
                filter === key
                  ? "bg-[#704553] text-white"
                  : "border border-[#ddd3cf] bg-[#faf7f4] text-[#584e55] hover:bg-[#eee6df]"
              }`}
            >
              {label}
            </button>
          ))}
          <Link href="/impact" className="btn btn-sm ml-1">
            Impact Atlas
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>

      <div className="relative bg-[#faf7f4]">
        {nodes.length === 0 ? (
          <div className="flex h-[360px] flex-col items-center justify-center px-6 text-center">
            <GitBranch size={24} className="text-[#ad8793]" />
            <div className="mt-2 text-[15px] font-medium text-[#292229]">
              No knowledge nodes returned
            </div>
            <p className="mt-1 max-w-sm text-[14px] text-[#6f646b]">
              Seed the fictional demo or add a memory to inspect relationships.
            </p>
          </div>
        ) : (
          <svg
            viewBox="0 0 940 380"
            className="h-[370px] w-full select-none"
            role="img"
            aria-label="Interactive cognitive knowledge cortex"
          >
            <defs>
              <pattern id="cortex-micro-dots" width="24" height="24" patternUnits="userSpaceOnUse">
                <circle cx="1.5" cy="1.5" r="0.9" fill="#cbbeb8" opacity="0.55" />
              </pattern>
              <radialGradient id="focal-halo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ad8793" stopOpacity="0.3" />
                <stop offset="65%" stopColor="#d8bda7" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#faf7f4" stopOpacity="0" />
              </radialGradient>
              <marker
                id="cortex-arrow"
                viewBox="0 0 10 10"
                refX="8"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#704553" opacity="0.82" />
              </marker>
            </defs>

            <rect width="940" height="380" fill="url(#cortex-micro-dots)" />

            {positioned
              .filter((n) => n.isFocal)
              .map((focal) => (
                <g key={`halo-${focal.id}`} transform={`translate(${focal.x}, ${focal.y})`}>
                  <circle r="86" fill="url(#focal-halo)" />
                  <circle
                    r="58"
                    fill="none"
                    stroke="#d8bda7"
                    strokeWidth="1.2"
                    strokeDasharray="3 4"
                    opacity="0.8"
                  />
                </g>
              ))}

            {visibleEdges.map((edge) => {
              const src = posMap.get(edge.source);
              const tgt = posMap.get(edge.target);
              if (!src || !tgt) return null;
              const isHighlighted =
                activeFocusId && (edge.source === activeFocusId || edge.target === activeFocusId);
              const midX = (src.x + tgt.x) / 2;
              const bendY = (src.y + tgt.y) / 2 + (src.y < tgt.y ? -16 : 16);
              const d = `M ${src.x} ${src.y} Q ${midX} ${bendY}, ${tgt.x} ${tgt.y}`;
              return (
                <path
                  key={edge.id}
                  d={d}
                  fill="none"
                  stroke={isHighlighted ? "#704553" : "#b98e7d"}
                  strokeWidth={isHighlighted ? 2.5 : 1.7}
                  strokeOpacity={activeFocusId && !isHighlighted ? 0.3 : 0.85}
                  markerEnd="url(#cortex-arrow)"
                />
              );
            })}

            {positioned.map((node) => {
              const color = STATUS_COLOR[node.status] || "#6f6970";
              const isSelected = activeFocusId === node.id;
              const isConnected = connectedStats.ids.has(node.id);
              const dimmed = activeFocusId && !isConnected && visibleEdges.length > 0;
              const cleanLabel = node.label.replace(/^FICTIONAL DEMO:\s*/i, "");
              const shortLabel =
                cleanLabel.length > 29 ? cleanLabel.slice(0, 28) + "…" : cleanLabel;

              const labelBelow = Boolean(node.isFocal);
              const labelLeft = !node.isFocal && node.x < 340;

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => setSelectedId(node.id)}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  style={{ cursor: "pointer", opacity: dimmed ? 0.45 : 1 }}
                >
                  {isSelected && (
                    <circle
                      r={node.isFocal ? 33 : node.type === "decision" ? 21 : 24}
                      fill="none"
                      stroke="#704553"
                      strokeWidth="1.6"
                      strokeDasharray="3 3"
                    />
                  )}

                  {node.type === "decision" ? (
                    <g>
                      <rect
                        x="-13"
                        y="-13"
                        width="26"
                        height="26"
                        rx="6"
                        fill="#fffcfa"
                        stroke={color}
                        strokeWidth={isSelected ? 2.6 : 2}
                      />
                      <circle r="4.8" fill={color} />
                    </g>
                  ) : (
                    <g>
                      <circle
                        r={node.isFocal ? 26 : 18}
                        fill="#fffcfa"
                        stroke={color}
                        strokeWidth={isSelected ? 2.8 : 2.2}
                      />
                      <circle r={node.isFocal ? 11 : 7.5} fill={color} opacity="0.92" />
                    </g>
                  )}

                  <g
                    transform={
                      labelBelow
                        ? "translate(0, 42)"
                        : labelLeft
                        ? "translate(-24, 5)"
                        : "translate(22, 5)"
                    }
                  >
                    <text
                      textAnchor={labelBelow ? "middle" : labelLeft ? "end" : "start"}
                      fontSize="13.5"
                      fontWeight={isSelected ? 600 : 500}
                      fill="#292229"
                      stroke="#faf7f4"
                      strokeWidth="4.5"
                      paintOrder="stroke"
                    >
                      {shortLabel}
                    </text>
                  </g>
                </g>
              );
            })}
          </svg>
        )}

        {nodes.length > 0 && edges.length === 0 && (
          <div className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e3cba1] bg-[#fbf3e5] px-4 py-2.5 text-[14px] text-[#7a5d29]">
            <span>Backend returned 0 dependency relationships.</span>
            {onBackfill && (
              <button
                type="button"
                onClick={onBackfill}
                disabled={backfilling}
                className="btn btn-sm bg-white"
              >
                <RefreshCw size={13} className={backfilling ? "animate-spin" : ""} />
                {backfilling ? "Backfilling…" : "Backfill Demo Links"}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#ddd3cf] bg-[#fffcfa] px-4 py-3 text-[13px]">
        <div className="flex flex-wrap items-center gap-5 text-[#584e55]">
          <span className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-[#56734d] bg-[#edf4eb]" />
            Memory
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-[3px] border-2 border-[#704553] bg-[#fffcfa]" />
            Decision
          </span>
          <span className="flex items-center gap-2">
            <span className="inline-block h-[2.5px] w-5 bg-[#b98e7d]" />
            Dependency ({visibleEdges.length})
          </span>
        </div>

        {activeNode && (
          <div className="flex items-center gap-2.5">
            <span className="max-w-[260px] truncate font-semibold text-[#292229]">
              {activeNode.label.replace(/^FICTIONAL DEMO:\s*/i, "")}
            </span>
            <StatusPill value={activeNode.status} />
            <span className="font-mono-tabular text-[12.5px] text-[#6f646b]">
              {connectedStats.incoming} in · {connectedStats.outgoing} out
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
