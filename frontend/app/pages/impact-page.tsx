"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { GitFork, Plus, RefreshCw, Trash2 } from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  DecisionRecord,
  DependencyRecord,
  GraphResponse,
  ImpactResponse,
  MemoryRecord,
} from "../lib/types";
import { ErrorBanner, PageHeader, SectionHead, StatusPill, SuccessBanner } from "../components/ui";

interface NodeCardData extends Record<string, unknown> {
  label: string;
  status: string;
  nodeType: "memory" | "decision";
  impactRole?: "source" | "direct" | "indirect" | "none";
  isSelected?: boolean;
}

const STATUS_DOT: Record<string, string> = {
  valid: "#627e58",
  at_risk: "#b58a49",
  expired: "#a64f52",
  superseded: "#92718f",
  unverified: "#8b8085",
  active: "#704553",
};

function MemoryFlowNode({ data }: NodeProps) {
  const d = data as NodeCardData;
  const color = STATUS_DOT[d.status] || "#8b8085";

  const surfaceStyle =
    d.impactRole === "source"
      ? "border-[#704553] bg-[#fffcfa] ring-4 ring-[#704553]/15"
      : d.impactRole === "direct"
      ? "border-[#a64f52] bg-[#faecec]"
      : d.impactRole === "indirect"
      ? "border-[#b58a49] bg-[#fbf4e7]"
      : d.status === "superseded"
      ? "border-[#92718f] bg-[#f5eff5]"
      : "border-[#ddd3cf] bg-[#fffcfa]";

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border-2 px-4 py-3.5 text-center shadow-sm transition ${surfaceStyle}`}
      style={{ width: 196, minHeight: 94 }}
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-[#ad8793]" />
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#584e55]">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        {d.status.replace(/_/g, " ")}
      </div>
      <div className="mt-1.5 line-clamp-2 text-[13.5px] font-semibold leading-snug text-[#292229]">
        {d.label.replace(/^FICTIONAL DEMO:\s*/i, "")}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !bg-[#704553]" />
    </div>
  );
}

function DecisionFlowNode({ data }: NodeProps) {
  const d = data as NodeCardData;
  const surfaceStyle =
    d.impactRole === "direct"
      ? "border-[#a64f52] bg-[#faebeb]"
      : d.impactRole === "indirect"
      ? "border-[#b58a49] bg-[#fbf3e5]"
      : "border-[#b98e7d] bg-[#fffcfa]";

  return (
    <div
      className={`rounded-xl border-2 px-4 py-3 shadow-sm transition ${surfaceStyle}`}
      style={{ width: 215 }}
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-[#704553]" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#704553]">
          Decision
        </span>
        <StatusPill value={d.status} />
      </div>
      <div className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#292229]">
        {d.label.replace(/^FICTIONAL DEMO:\s*/i, "")}
      </div>
    </div>
  );
}

const nodeTypes = {
  memoryNode: MemoryFlowNode,
  decisionNode: DecisionFlowNode,
};

function FitViewSync({ nodeCount }: { nodeCount: number }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (nodeCount > 0) {
      const id = setTimeout(() => {
        fitView({ padding: 0.2, duration: 250 });
      }, 60);
      return () => clearTimeout(id);
    }
  }, [nodeCount, fitView]);
  return null;
}

export function ImpactPage() {
  const [graph, setGraph] = useState<GraphResponse>({ nodes: [], edges: [] });
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [deps, setDeps] = useState<DependencyRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [impact, setImpact] = useState<ImpactResponse | null>(null);
  const [graphFilter, setGraphFilter] = useState<"all" | "impacted" | "decisions">("all");

  const [newSource, setNewSource] = useState("");
  const [newTarget, setNewTarget] = useState("");
  const [newSeverity, setNewSeverity] = useState("high");
  const [linking, setLinking] = useState(false);
  const [showLinkForm, setShowLinkForm] = useState(false);

  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const loadAtlas = useCallback(async () => {
    setError("");
    try {
      const [g, m, d, dp] = await Promise.all([
        expiryApi.graph(),
        expiryApi.memories(200),
        expiryApi.decisions(),
        expiryApi.dependencies(),
      ]);
      setGraph(g);
      const memItems = m.items || [];
      const decItems = d.items || [];
      setMemories(memItems);
      setDecisions(decItems);
      setDeps(dp.items || []);
      setSelectedId(
        (prev) =>
          prev ||
          (memItems.find((x) => x.subject === "Payment API") || memItems[0])?.id ||
          null
      );
      setNewSource((prev) => prev || memItems[0]?.id || "");
      setNewTarget((prev) => prev || decItems[0]?.id || "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load Impact Atlas.");
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      expiryApi.graph(),
      expiryApi.memories(200),
      expiryApi.decisions(),
      expiryApi.dependencies(),
    ])
      .then(([g, m, d, dp]) => {
        if (!active) return;
        setGraph(g);
        const memItems = m.items || [];
        const decItems = d.items || [];
        setMemories(memItems);
        setDecisions(decItems);
        setDeps(dp.items || []);
        setSelectedId(
          (prev) =>
            prev ||
            (memItems.find((x) => x.subject === "Payment API") || memItems[0])?.id ||
            null
        );
        setNewSource((prev) => prev || memItems[0]?.id || "");
        setNewTarget((prev) => prev || decItems[0]?.id || "");
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load Impact Atlas.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    const isMemory = graph.nodes.some((n) => n.id === selectedId && n.type === "memory");
    if (!isMemory) return;
    let active = true;
    expiryApi
      .impact(selectedId)
      .then((res) => {
        if (active) setImpact(res);
      })
      .catch(() => {
        if (active) setImpact(null);
      });
    return () => {
      active = false;
    };
  }, [selectedId, graph.nodes]);

  const nodeLabelMap = useMemo(
    () => new Map(graph.nodes.map((n) => [n.id, n.label])),
    [graph.nodes]
  );

  const { directSet, indirectSet } = useMemo(() => {
    const direct = new Set<string>();
    const indirect = new Set<string>();
    if (!impact) return { directSet: direct, indirectSet: indirect };
    for (const p of impact.paths) {
      if (p.length === 2) direct.add(p[1]);
      if (p.length > 2) {
        for (let i = 2; i < p.length; i++) indirect.add(p[i]);
      }
    }
    direct.forEach((id) => indirect.delete(id));
    return { directSet: direct, indirectSet: indirect };
  }, [impact]);

  const filteredGraphNodes = useMemo(() => {
    if (graphFilter === "all") return graph.nodes;
    if (graphFilter === "decisions") return graph.nodes.filter((n) => n.type === "decision");
    const impacted = new Set([
      ...(selectedId ? [selectedId] : []),
      ...Array.from(directSet),
      ...Array.from(indirectSet),
    ]);
    return graph.nodes.filter((n) => impacted.has(n.id));
  }, [graph.nodes, graphFilter, selectedId, directSet, indirectSet]);

  const flowNodes = useMemo<Node[]>(() => {
    const mems = filteredGraphNodes.filter((n) => n.type === "memory");
    const decs = filteredGraphNodes.filter((n) => n.type === "decision");
    const targetIds = new Set(graph.edges.map((e) => e.target));
    const rootMems = mems.filter((m) => !targetIds.has(m.id));
    const relayMems = mems.filter((m) => targetIds.has(m.id));

    const result: Node[] = [];
    const roleFor = (id: string): NodeCardData["impactRole"] => {
      if (id === selectedId) return "source";
      if (directSet.has(id)) return "direct";
      if (indirectSet.has(id)) return "indirect";
      return "none";
    };

    const placeCol = (items: typeof filteredGraphNodes, x: number, rowGap: number) => {
      const startY = Math.max(30, 260 - ((items.length - 1) * rowGap) / 2);
      items.forEach((n, idx) => {
        result.push({
          id: n.id,
          type: n.type === "decision" ? "decisionNode" : "memoryNode",
          position: { x, y: startY + idx * rowGap },
          data: {
            label: n.label,
            status: n.status,
            nodeType: n.type,
            impactRole: roleFor(n.id),
            isSelected: n.id === selectedId,
          } satisfies NodeCardData,
        });
      });
    };

    if (relayMems.length > 0 && rootMems.length > 0) {
      placeCol(rootMems, 40, 125);
      placeCol(relayMems, 310, 130);
      placeCol(decs, 595, 96);
    } else if (mems.length > 0 && decs.length > 0) {
      placeCol(mems, 70, 125);
      placeCol(decs, 470, 96);
    } else {
      placeCol(filteredGraphNodes, 250, 100);
    }
    return result;
  }, [filteredGraphNodes, graph.edges, selectedId, directSet, indirectSet]);

  const flowEdges = useMemo<Edge[]>(() => {
    const visibleIds = new Set(flowNodes.map((n) => n.id));
    const impactPairs = new Set<string>();
    if (impact) {
      for (const path of impact.paths) {
        for (let i = 0; i < path.length - 1; i++) {
          impactPairs.add(`${path[i]}->${path[i + 1]}`);
        }
      }
    }
    return graph.edges
      .filter((e) => visibleIds.has(e.source) && visibleIds.has(e.target))
      .map((e) => {
        const highlighted = impactPairs.has(`${e.source}->${e.target}`);
        return {
          id: e.id,
          source: e.source,
          target: e.target,
          label: e.relationship.replace(/_/g, " "),
          type: "bezier",
          animated: highlighted,
          style: {
            stroke: highlighted ? "#704553" : "#b98e7d",
            strokeWidth: highlighted ? 2.4 : 1.5,
          },
          labelStyle: { fontSize: 10, fill: "#62575e", fontWeight: 500 },
          labelBgStyle: { fill: "#faf7f4", fillOpacity: 0.9 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: highlighted ? "#704553" : "#b98e7d",
          },
        };
      });
  }, [graph.edges, flowNodes, impact]);

  const selectedNode = graph.nodes.find((n) => n.id === selectedId) || null;

  async function handleAddDependency(e: React.FormEvent) {
    e.preventDefault();
    if (!newSource || !newTarget || newSource === newTarget) return;
    setLinking(true);
    setError("");
    setFeedback("");
    try {
      await expiryApi.createDependency({
        source_memory_id: newSource,
        dependent_memory_or_decision_id: newTarget,
        relationship_type: "depends_on",
        impact_severity: newSeverity,
        description: "Created in Impact Atlas",
      });
      setFeedback("Dependency relationship linked.");
      setShowLinkForm(false);
      await loadAtlas();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to link dependency.");
    } finally {
      setLinking(false);
    }
  }

  async function handleDeleteDep(id: string) {
    setError("");
    try {
      await expiryApi.deleteDependency(id);
      setFeedback("Dependency edge removed.");
      await loadAtlas();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to remove dependency.");
    }
  }

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Neural Dependency Topology"
        title="Impact Atlas"
        subtitle="Trace direct and multi-hop consequences when memories expire or are superseded."
        artworkSrc="/visuals/hero-neural-palimpsest.png"
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setShowLinkForm((v) => !v)}
              className="btn"
            >
              <GitFork size={14} />
              {showLinkForm ? "Hide Linker" : "Link Dependency"}
            </button>
            <button type="button" onClick={loadAtlas} className="btn">
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        }
      />

      <ErrorBanner message={error} />
      <SuccessBanner message={feedback} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_350px]">
        {/* Warm Ivory React Flow Canvas */}
        <section className="surface-card overflow-hidden">
          <div className="section-header flex-wrap">
            <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-[#62575e]">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#627e58]" /> Memory
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-[#704553]" /> Decision
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#a64f52]" /> Direct Impact
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#b58a49]" /> Indirect Impact
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  ["all", "All Nodes"],
                  ["impacted", "Impacted Only"],
                  ["decisions", "Decisions"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setGraphFilter(key)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                    graphFilter === key
                      ? "bg-[#704553] text-white"
                      : "border border-[#ddd3cf] bg-[#faf7f4] text-[#62575e] hover:bg-[#eee6df]"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="expiry-reactflow h-[560px] w-full"
            style={{ backgroundColor: "#faf7f4" }}
          >
            <ReactFlowProvider>
              <ReactFlow
                className="light"
                nodes={flowNodes}
                edges={flowEdges}
                nodeTypes={nodeTypes}
                fitView
                fitViewOptions={{ padding: 0.2 }}
                style={{ backgroundColor: "#faf7f4" }}
                onNodeClick={(_, node) => setSelectedId(node.id)}
              >
                <FitViewSync nodeCount={flowNodes.length} />
                <Background
                  bgColor="#faf7f4"
                  variant={BackgroundVariant.Dots}
                  color="#d3c6bf"
                  gap={22}
                  size={1.2}
                />
                <Controls />
              </ReactFlow>
            </ReactFlowProvider>
          </div>
        </section>

        {/* Right Node Inspector */}
        <aside className="space-y-3">
          <div className="surface-card overflow-hidden">
            <SectionHead
              title="Node Inspector"
              subtitle={selectedNode ? `${selectedNode.type} node` : "Click any node"}
            />
            {!selectedNode ? (
              <div className="p-6 text-center text-[12px] text-[#8b8085]">
                Select any node to trace direct and indirect impact paths.
              </div>
            ) : (
              <div className="space-y-3.5 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                    {selectedNode.type}
                  </span>
                  <StatusPill value={selectedNode.status} />
                </div>
                <h2 className="font-serif-editorial text-[21px] font-medium leading-snug text-[#292229]">
                  {selectedNode.label.replace(/^FICTIONAL DEMO:\s*/i, "")}
                </h2>

                {selectedNode.type === "memory" && impact && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-[#e4bfc0] bg-[#faecec] p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-[#8e3e41]">
                          Direct Impact
                        </div>
                        <div className="font-mono-tabular mt-0.5 text-[20px] font-semibold text-[#7a3134]">
                          {directSet.size}
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#e6d1aa] bg-[#fbf4e7] p-2.5">
                        <div className="text-[10px] uppercase tracking-wider text-[#8c672c]">
                          Indirect Impact
                        </div>
                        <div className="font-mono-tabular mt-0.5 text-[20px] font-semibold text-[#7a5822]">
                          {indirectSet.size}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                        <span>Impact Paths ({impact.paths.length})</span>
                        <span>{impact.cycles_protected ? "Cycle-safe" : ""}</span>
                      </div>
                      {impact.paths.length === 0 ? (
                        <div className="rounded-md border border-[#ddd3cf] bg-[#faf7f4] p-3 text-[12px] text-[#8b8085]">
                          No downstream dependencies recorded from this memory.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {impact.paths.map((path, idx) => (
                            <div
                              key={idx}
                              className="flex flex-wrap items-center gap-1 rounded-md border border-[#ddd3cf] bg-[#faf7f4] px-2.5 py-2 text-[11px]"
                            >
                              {path.map((pid, j) => (
                                <React.Fragment key={`${pid}-${j}`}>
                                  {j > 0 && <span className="text-[#ad8793]">→</span>}
                                  <span
                                    className={
                                      j === path.length - 1
                                        ? "font-semibold text-[#704553]"
                                        : "text-[#62575e]"
                                    }
                                  >
                                    {(nodeLabelMap.get(pid) || pid.slice(0, 8)).replace(
                                      /^FICTIONAL DEMO:\s*/i,
                                      ""
                                    )}
                                  </span>
                                </React.Fragment>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>

          {showLinkForm && (
            <div className="surface-card overflow-hidden">
              <SectionHead title="Link Dependency" subtitle="Create or remove graph edges" />
              <form onSubmit={handleAddDependency} className="space-y-2.5 p-4">
                <div>
                  <label className="field-label">Source Memory</label>
                  <select
                    className="field-select"
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value)}
                  >
                    {memories.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="field-label">Dependent Node</label>
                  <select
                    className="field-select"
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                  >
                    <optgroup label="Decisions">
                      {decisions.map((d) => (
                        <option key={d.id} value={d.id}>
                          Decision: {d.title}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Memories">
                      {memories.map((m) => (
                        <option key={m.id} value={m.id}>
                          Memory: {m.title}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>
                <div>
                  <label className="field-label">Severity</label>
                  <select
                    className="field-select"
                    value={newSeverity}
                    onChange={(e) => setNewSeverity(e.target.value)}
                  >
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                </div>
                <button type="submit" disabled={linking} className="btn btn-primary w-full">
                  <Plus size={14} />
                  {linking ? "Linking…" : "Create Dependency"}
                </button>
              </form>

              {deps.length > 0 && (
                <div className="max-h-40 overflow-y-auto border-t border-[#ddd3cf]">
                  {deps.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between gap-2 border-b border-[#ddd3cf] px-4 py-2 text-[11px] last:border-0"
                    >
                      <div className="min-w-0 truncate text-[#62575e]">
                        {(nodeLabelMap.get(d.source_memory_id) || d.source_memory_id.slice(0, 8)).replace(
                          /^FICTIONAL DEMO:\s*/i,
                          ""
                        )}{" "}
                        →{" "}
                        {(
                          nodeLabelMap.get(d.dependent_memory_or_decision_id) ||
                          d.dependent_memory_or_decision_id.slice(0, 8)
                        ).replace(/^FICTIONAL DEMO:\s*/i, "")}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDep(d.id)}
                        className="rounded p-1 text-[#8b8085] hover:bg-[#faecec] hover:text-[#a64f52]"
                        title="Delete dependency"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
