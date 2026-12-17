"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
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
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitFork,
  Network,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  DecisionRecord,
  DependencyRecord,
  GraphResponse,
  ImpactResponse,
  MemoryRecord,
} from "../lib/types";
import {
  DisclosureSection,
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  SuccessBanner,
  formatMemoryTitle,
} from "../components/ui";

interface NodeCardData extends Record<string, unknown> {
  label: string;
  status: string;
  nodeType: "memory" | "decision";
  impactRole?: "source" | "direct" | "indirect" | "none";
  isSelected?: boolean;
}

const STATUS_DOT: Record<string, string> = {
  valid: "#4d6b45",
  at_risk: "#8f6728",
  expired: "#923c40",
  superseded: "#745171",
  unverified: "#5e575f",
  active: "#704553",
};

function MemoryFlowNode({ data }: NodeProps) {
  const d = data as NodeCardData;
  const color = STATUS_DOT[d.status] || "#5e575f";

  const surfaceStyle =
    d.impactRole === "source"
      ? "border-[#704553] bg-[#fffcfa] ring-4 ring-[#704553]/20"
      : d.impactRole === "direct"
      ? "border-[#923c40] bg-[#fae9ea]"
      : d.impactRole === "indirect"
      ? "border-[#8f6728] bg-[#fbf2e2]"
      : d.status === "superseded"
      ? "border-[#745171] bg-[#f3ebf4]"
      : "border-[#b8a59c] bg-[#fffcfa]";

  return (
    <div
      className={`flex flex-col items-center justify-center rounded-2xl border-2 px-4 py-3.5 text-center shadow-sm transition ${surfaceStyle}`}
      style={{ width: 210, minHeight: 98 }}
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-[#ad8793]" />
      <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.08em] text-[#534750]">
        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
        {d.status.replace(/_/g, " ")}
      </div>
      <div className="mt-1.5 line-clamp-2 text-[14.5px] font-semibold leading-snug text-[#261e25]">
        {formatMemoryTitle(d.label).replace(/^FICTIONAL DEMO:\s*/i, "")}
      </div>
      <Handle type="source" position={Position.Right} className="!h-2.5 !w-2.5 !bg-[#704553]" />
    </div>
  );
}

function DecisionFlowNode({ data }: NodeProps) {
  const d = data as NodeCardData;
  const surfaceStyle =
    d.impactRole === "direct"
      ? "border-[#923c40] bg-[#fae9ea]"
      : d.impactRole === "indirect"
      ? "border-[#8f6728] bg-[#fbf2e2]"
      : "border-[#b98e7d] bg-[#fffcfa]";

  return (
    <div
      className={`rounded-xl border-2 px-4 py-3.5 shadow-sm transition ${surfaceStyle}`}
      style={{ width: 226 }}
    >
      <Handle type="target" position={Position.Left} className="!h-2.5 !w-2.5 !bg-[#704553]" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold uppercase tracking-[0.09em] text-[#704553]">
          Decision
        </span>
        <StatusPill value={d.status} />
      </div>
      <div className="mt-1.5 text-[14.5px] font-semibold leading-snug text-[#261e25]">
        {d.label.replace(/^FICTIONAL DEMO:\s*/i, "")}
      </div>
    </div>
  );
}

const nodeTypes = {
  memoryNode: MemoryFlowNode,
  decisionNode: DecisionFlowNode,
};

function FitViewSync({ nodeCount, openKey }: { nodeCount: number; openKey: boolean }) {
  const { fitView } = useReactFlow();
  useEffect(() => {
    if (nodeCount > 0 && openKey) {
      const id = setTimeout(() => {
        fitView({ padding: 0.2, duration: 250 });
      }, 90);
      return () => clearTimeout(id);
    }
  }, [nodeCount, openKey, fitView]);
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
  const [graphOpen, setGraphOpen] = useState(false);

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

  // Build plain-English decision impact cards linking each decision back to its upstream dependencies
  const decisionCards = useMemo(() => {
    const memMap = new Map(memories.map((m) => [m.id, m]));
    return decisions
      .slice()
      .sort((a, b) => (a.status === "at_risk" ? -1 : 1) - (b.status === "at_risk" ? -1 : 1))
      .map((dec) => {
        const directSources = deps
          .filter((d) => d.dependent_memory_or_decision_id === dec.id)
          .map((d) => ({
            dep: d,
            memory: memMap.get(d.source_memory_id) || null,
          }));
        const hasFlagged = dec.status === "at_risk";
        return {
          decision: dec,
          sources: directSources,
          recommendation: hasFlagged
            ? "Review updated upstream claim and verify this service before release."
            : "Upstream knowledge is healthy; continue periodic monitoring.",
        };
      });
  }, [decisions, deps, memories]);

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
      placeCol(rootMems, 40, 128);
      placeCol(relayMems, 325, 132);
      placeCol(decs, 620, 102);
    } else if (mems.length > 0 && decs.length > 0) {
      placeCol(mems, 70, 128);
      placeCol(decs, 490, 102);
    } else {
      placeCol(filteredGraphNodes, 250, 105);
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
            strokeWidth: highlighted ? 2.5 : 1.75,
          },
          labelStyle: { fontSize: 12, fill: "#534750", fontWeight: 600 },
          labelBgStyle: { fill: "#faf7f4", fillOpacity: 0.92 },
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: highlighted ? "#704553" : "#b98e7d",
          },
        };
      });
  }, [graph.edges, flowNodes, impact]);

  const selectedNode = graph.nodes.find((n) => n.id === selectedId) || null;
  const exposedCount = decisions.filter((d) => d.status === "at_risk").length;

  function focusGraphForNode(nodeId: string) {
    setSelectedId(nodeId);
    setGraphOpen(true);
    setTimeout(() => {
      document.getElementById("dependency-graph-section")?.scrollIntoView({ behavior: "smooth" });
    }, 60);
  }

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
    <div className="space-y-6">
      <PageHeader
        eyebrow="Downstream Decision Intelligence"
        title="Impact Atlas"
        subtitle="See which business or engineering decisions depend on changing knowledge, inspect consequences in plain language, and explore multi-hop dependency paths."
        artworkSrc="/visuals/impact-neural-topology.png"
        artworkAlt="Organic dendritic arborization branching into downstream pathways"
        actions={
          <>
            <button
              type="button"
              onClick={() => focusGraphForNode(selectedId || graph.nodes[0]?.id || "")}
              className="btn btn-primary"
            >
              <Network size={18} />
              Inspect Dependencies
            </button>
            <button
              type="button"
              onClick={() => setShowLinkForm((v) => !v)}
              className="btn"
            >
              <GitFork size={17} className="text-[#704553]" />
              {showLinkForm ? "Hide Linker" : "Link Dependency"}
            </button>
            <button type="button" onClick={loadAtlas} className="btn">
              <RefreshCw size={17} />
              Refresh
            </button>
          </>
        }
        tutorial={{
          title: "How Impact Atlas Works",
          whatItDoes:
            "Maps how a single changing or expiring claim cascades across SDKs, policies, and real-world engineering decisions.",
          whyItMatters:
            "Catching an outdated memory is only half the battle — you also need to know which checkout flows, billing pipelines, or services rely on it.",
          howToUse: [
            "Review prioritized Exposed Decisions below to see what is at risk right now.",
            "Click 'Review Impact' on any decision to trace its upstream memory paths.",
            "Expand 'Explore Dependency Graph' whenever you want interactive visual topology.",
          ],
          whatHappensNext:
            "Once you mitigate exposed decisions, verify updated claims in Learning Lab to adapt verification cadence.",
          nextStepLabel: "Continue to Learning Lab",
          nextStepHref: "/learning",
        }}
      />

      <ErrorBanner message={error} />
      <SuccessBanner message={feedback} />

      {/* Action-First Summary Strip */}
      <section className="surface-card flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-start gap-3.5">
          {exposedCount > 0 ? (
            <AlertTriangle size={24} className="mt-0.5 shrink-0 text-[#8f6728]" />
          ) : (
            <CheckCircle2 size={24} className="mt-0.5 shrink-0 text-[#4d6b45]" />
          )}
          <div>
            <h2 className="editorial-section-title">
              {exposedCount > 0
                ? `${exposedCount} Decision${exposedCount === 1 ? "" : "s"} Exposed to Upstream Knowledge Changes`
                : "All Tracked Decisions Currently Have Healthy Upstream Support"}
            </h2>
            <p className="mt-1 text-[16px] text-[#534750]">
              {graph.edges.length} verified dependency relationships tracked across{" "}
              {decisions.length} operational decisions.
            </p>
          </div>
        </div>
        <Link href="/evidence" className="btn btn-sm">
          Evaluate New Evidence <ArrowRight size={15} />
        </Link>
      </section>

      {/* Optional Link Dependency Composer */}
      {showLinkForm && (
        <section className="interactive-card selected p-6">
          <h3 className="text-[20px] font-semibold text-[#261e25]">Create Dependency Edge</h3>
          <p className="mt-1 text-[15px] text-[#685c63]">
            Connect a source memory to any dependent decision or downstream memory.
          </p>
          <form onSubmit={handleAddDependency} className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-4">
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
            <div className="flex items-end">
              <button type="submit" disabled={linking} className="btn btn-primary w-full">
                <Plus size={16} />
                {linking ? "Linking…" : "Create Link"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Priority: Affected Decisions, Consequences & Recommended Actions */}
      <section className="space-y-4">
        <div className="px-1">
          <h2 className="editorial-section-title">Affected Decisions &amp; Consequences</h2>
          <p className="mt-1 text-[16px] text-[#534750]">
            Prioritized list of operational decisions, upstream memory links, and recommended steps.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {decisionCards.map(({ decision, sources, recommendation }) => {
            const firstSourceId = sources[0]?.dep.source_memory_id || selectedId || "";
            return (
              <div
                key={decision.id}
                className={`interactive-card flex flex-col justify-between p-6 ${
                  decision.status === "at_risk" ? "border-[#dbbe89] bg-[#fffdf9]" : ""
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-[14px] font-semibold uppercase tracking-[0.09em] text-[#704553]">
                      <ShieldAlert size={16} />
                      Decision
                    </span>
                    <StatusPill value={decision.status} />
                  </div>
                  <h3 className="mt-2.5 text-[22px] font-semibold text-[#261e25]">
                    {decision.title}
                  </h3>
                  <p className="mt-2 text-[15.5px] leading-relaxed text-[#534750]">
                    {decision.description || recommendation}
                  </p>

                  {sources.length > 0 && (
                    <div className="mt-4 rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-3.5 text-[14.5px]">
                      <div className="font-semibold text-[#261e25]">
                        Direct Upstream Dependencies ({sources.length}):
                      </div>
                      <ul className="mt-1.5 space-y-1 text-[#534750]">
                        {sources.map(({ dep, memory }) => (
                          <li key={dep.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">
                              • {(memory?.title || dep.source_memory_id.slice(0, 8)).replace(/^FICTIONAL DEMO:\s*/i, "")}
                            </span>
                            <StatusPill value={memory?.status || "unverified"} />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="mt-3 text-[15px] font-medium text-[#704553]">
                    Recommended action: {recommendation}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2.5 border-t border-[#e3d7d1] pt-4">
                  <button
                    type="button"
                    onClick={() => focusGraphForNode(firstSourceId || decision.id)}
                    className="btn btn-primary btn-sm"
                  >
                    Review Impact
                  </button>
                  <button
                    type="button"
                    onClick={() => focusGraphForNode(decision.id)}
                    className="btn btn-sm"
                  >
                    Inspect Dependencies
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Progressive Disclosure: Interactive Neural Dependency Graph */}
      <div id="dependency-graph-section">
        <DisclosureSection
          title="Explore Dependency Graph"
          subtitle="Interactive warm-ivory React Flow topology showing direct links, multi-hop relay nodes, and path inspector."
          badge={`${graph.nodes.length} nodes · ${graph.edges.length} edges`}
          icon={<Network size={20} />}
          open={graphOpen}
          onToggle={setGraphOpen}
        >
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_370px]">
              {/* Warm Ivory React Flow Canvas */}
              <section className="surface-card overflow-hidden">
                <div className="section-header flex-wrap">
                  <div className="flex flex-wrap items-center gap-4 text-[13.5px] font-medium text-[#534750]">
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-full bg-[#4d6b45]" /> Memory
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-[3px] bg-[#704553]" /> Decision
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-full bg-[#923c40]" /> Direct Impact
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-3 w-3 rounded-full bg-[#8f6728]" /> Indirect Impact
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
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
                        className={`filter-pill ${graphFilter === key ? "active" : ""}`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="expiry-reactflow h-[540px] w-full"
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
                      <FitViewSync nodeCount={flowNodes.length} openKey={graphOpen} />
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
              <aside className="space-y-4">
                <div className="surface-card overflow-hidden">
                  <SectionHead
                    title="Node Inspector"
                    subtitle={selectedNode ? `${selectedNode.type} node` : "Click any node"}
                  />
                  {!selectedNode ? (
                    <div className="p-8 text-center text-[15px] text-[#685c63]">
                      Select any node to trace direct and indirect impact paths.
                    </div>
                  ) : (
                    <div className="space-y-4 p-5">
                      <div className="flex items-center justify-between">
                        <span className="text-[13px] font-semibold uppercase tracking-[0.11em] text-[#685c63]">
                          {selectedNode.type}
                        </span>
                        <StatusPill value={selectedNode.status} />
                      </div>
                      <h2 className="font-serif-editorial text-[26px] leading-snug text-[#261e25]">
                        {selectedNode.label.replace(/^FICTIONAL DEMO:\s*/i, "")}
                      </h2>

                      {selectedNode.type === "memory" && impact && (
                        <>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="rounded-xl border border-[#dcabae] bg-[#fae9ea] p-3.5">
                              <div className="text-[13px] font-semibold text-[#8e3e41]">
                                Direct Impact
                              </div>
                              <div className="font-mono-tabular mt-1 text-[24px] font-semibold text-[#7a3134]">
                                {directSet.size}
                              </div>
                            </div>
                            <div className="rounded-xl border border-[#dbbe89] bg-[#fbf2e2] p-3.5">
                              <div className="text-[13px] font-semibold text-[#8c672c]">
                                Indirect Impact
                              </div>
                              <div className="font-mono-tabular mt-1 text-[24px] font-semibold text-[#7a5822]">
                                {indirectSet.size}
                              </div>
                            </div>
                          </div>

                          <div>
                            <div className="mb-2 flex items-center justify-between text-[13px] font-semibold uppercase tracking-[0.1em] text-[#685c63]">
                              <span>Impact Paths ({impact.paths.length})</span>
                              <span>{impact.cycles_protected ? "Cycle-safe" : ""}</span>
                            </div>
                            {impact.paths.length === 0 ? (
                              <div className="rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4 text-[14.5px] text-[#685c63]">
                                No downstream dependencies recorded from this memory.
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {impact.paths.map((path, idx) => (
                                  <div
                                    key={idx}
                                    className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#d4c6bf] bg-[#faf7f4] px-3 py-2.5 text-[14px]"
                                  >
                                    {path.map((pid, j) => (
                                      <React.Fragment key={`${pid}-${j}`}>
                                        {j > 0 && <span className="text-[#ad8793]">→</span>}
                                        <span
                                          className={
                                            j === path.length - 1
                                              ? "font-semibold text-[#704553]"
                                              : "text-[#534750]"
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

                {deps.length > 0 && (
                  <div className="surface-card overflow-hidden">
                    <SectionHead title={`Stored Edges (${deps.length})`} />
                    <div className="max-h-56 divide-y divide-[#d4c6bf] overflow-y-auto">
                      {deps.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-center justify-between gap-2 px-4 py-2.5 text-[14px]"
                        >
                          <div className="min-w-0 truncate text-[#534750]">
                            {(
                              nodeLabelMap.get(d.source_memory_id) || d.source_memory_id.slice(0, 8)
                            ).replace(/^FICTIONAL DEMO:\s*/i, "")}{" "}
                            →{" "}
                            {(
                              nodeLabelMap.get(d.dependent_memory_or_decision_id) ||
                              d.dependent_memory_or_decision_id.slice(0, 8)
                            ).replace(/^FICTIONAL DEMO:\s*/i, "")}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteDep(d.id)}
                            className="rounded-lg p-1.5 text-[#685c63] hover:bg-[#fae9ea] hover:text-[#923c40]"
                            title="Delete dependency"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </div>
        </DisclosureSection>
      </div>
    </div>
  );
}
