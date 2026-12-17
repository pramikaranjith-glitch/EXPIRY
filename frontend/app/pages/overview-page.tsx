"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Bot,
  BrainCircuit,
  CheckCircle2,
  Compass,
  FileCheck2,
  FlaskConical,
  Network,
  Plus,
  SearchCheck,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  CollaborationRecord,
  DashboardResponse,
  DecisionRecord,
  EvidenceRecord,
  GraphResponse,
  LearningProfileRecord,
  MemoryRecord,
  ValidationEventRecord,
} from "../lib/types";
import { MemoryLifecyclePanel } from "../components/lifecycle-chart";
import { OverviewCortex } from "../components/overview-cortex";
import { useAppHealth } from "../components/shell";
import {
  DisclosureSection,
  ErrorBanner,
  HeroArtwork,
  HowItWorksCard,
  SectionHead,
  StatusPill,
  SuccessBanner,
  formatDateTime,
  formatDaysDelta,
  formatMemoryTitle,
  formatShortDate,
} from "../components/ui";
import { ChevronDown, ChevronUp } from "lucide-react";

const HEALTH_ORDER = ["valid", "at_risk", "expired", "superseded", "unverified"];
const HEALTH_COLORS: Record<string, string> = {
  valid: "#4d6b45",
  at_risk: "#8f6728",
  expired: "#923c40",
  superseded: "#745171",
  unverified: "#5e575f",
};

interface JourneyStep {
  num: number;
  title: string;
  description: string;
  actionLabel: string;
  href: string;
  completed: boolean;
  evidenceText: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}

export function OverviewPage() {
  const { refreshHealth } = useAppHealth();
  const [dashboard, setDashboard] = useState<DashboardResponse | null>(null);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [evidence, setEvidence] = useState<EvidenceRecord[]>([]);
  const [decisions, setDecisions] = useState<DecisionRecord[]>([]);
  const [graph, setGraph] = useState<GraphResponse>({ nodes: [], edges: [] });
  const [collaborations, setCollaborations] = useState<CollaborationRecord[]>([]);
  const [learningProfiles, setLearningProfiles] = useState<LearningProfileRecord[]>([]);
  const [learningHistory, setLearningHistory] = useState<ValidationEventRecord[]>([]);
  const [trustQueryRan, setTrustQueryRan] = useState(false);

  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [backfilling, setBackfilling] = useState(false);
  const [validatingId, setValidatingId] = useState<string | null>(null);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [completedOpen, setCompletedOpen] = useState(false);

  const loadAll = useCallback(async () => {
    setError("");
    try {
      const [dash, mems, grp, evs, decs, colls, profs, hist] = await Promise.all([
        expiryApi.dashboard(),
        expiryApi.memories(200),
        expiryApi.graph(),
        expiryApi.evidenceList().catch(() => ({ items: [] })),
        expiryApi.decisions().catch(() => ({ items: [] })),
        expiryApi.collaborations().catch(() => ({ items: [] })),
        expiryApi.learningProfiles().catch(() => ({ items: [] })),
        expiryApi.learningHistory().catch(() => ({ items: [] })),
      ]);
      setDashboard(dash);
      setMemories(mems.items || []);
      setGraph(grp);
      setEvidence(evs.items || []);
      setDecisions(decs.items || []);
      setCollaborations(colls.items || []);
      setLearningProfiles(profs.items || []);
      setLearningHistory(hist.items || []);
      await refreshHealth();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load EXPIRY overview.");
    }
  }, [refreshHealth]);

  useEffect(() => {
    let active = true;
    Promise.all([
      expiryApi.dashboard(),
      expiryApi.memories(200),
      expiryApi.graph(),
      expiryApi.evidenceList().catch(() => ({ items: [] })),
      expiryApi.decisions().catch(() => ({ items: [] })),
      expiryApi.collaborations().catch(() => ({ items: [] })),
      expiryApi.learningProfiles().catch(() => ({ items: [] })),
      expiryApi.learningHistory().catch(() => ({ items: [] })),
    ])
      .then(([dash, mems, grp, evs, decs, colls, profs, hist]) => {
        if (!active) return;
        try {
          if (typeof window !== "undefined") {
            setTrustQueryRan(Boolean(window.localStorage.getItem("expiry_trust_query_verified")));
          }
        } catch {
          // ignore storage failure
        }
        setDashboard(dash);
        setMemories(mems.items || []);
        setGraph(grp);
        setEvidence(evs.items || []);
        setDecisions(decs.items || []);
        setCollaborations(colls.items || []);
        setLearningProfiles(profs.items || []);
        setLearningHistory(hist.items || []);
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
      setFeedback("Dependency graph edges synchronized.");
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Dependency backfill failed.");
    } finally {
      setBackfilling(false);
    }
  }

  async function handleQuickValidate(id: string) {
    setValidatingId(id);
    setError("");
    setFeedback("");
    try {
      const res = await expiryApi.validateMemory(id, "success", "Verified from Overview attention queue");
      setFeedback(
        res.duplicate
          ? "Validation event already recorded recently."
          : `Verified memory: status is now ${res.memory.status}.`
      );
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

  const attentionQueue = useMemo(
    () => memories.filter((m) => m.status && m.status !== "valid" && m.status !== "superseded"),
    [memories]
  );
  const supersededMemories = useMemo(
    () => memories.filter((m) => m.status === "superseded"),
    [memories]
  );
  const exposedDecisions = useMemo(
    () => decisions.filter((d) => d.status === "at_risk"),
    [decisions]
  );
  const upcoming = dashboard?.upcoming_verifications || [];
  const activity = dashboard?.recent_activity || [];

  const journeySteps: JourneyStep[] = useMemo(() => {
    const step1Done = memories.length > 0;
    const step2Done = evidence.length > 0;
    const step3Done = memories.some((m) =>
      ["at_risk", "expired", "superseded"].includes(m.status)
    );
    const step4Done = exposedDecisions.length > 0 || graph.edges.length > 0;
    const step5Done = collaborations.some((c) => c.status === "completed");
    const step6Done =
      learningProfiles.some((p) => p.successful_validations + p.failed_validations > 0) ||
      learningHistory.length > 0;

    return [
      {
        num: 1,
        title: "Create your first memory",
        description:
          "Store an AI fact or operational claim with a source reliability rating and revalidation window.",
        actionLabel: step1Done ? "Add Another Memory" : "Create Memory",
        href: "/add-memory",
        completed: step1Done,
        evidenceText: step1Done ? `${memories.length} memories recorded` : "No memories stored yet",
        icon: Plus,
      },
      {
        num: 2,
        title: "Introduce new evidence",
        description:
          "Submit changelogs, audits, or observations to test whether stored claims are still accurate.",
        actionLabel: "Add Evidence",
        href: "/evidence",
        completed: step2Done,
        evidenceText: step2Done
          ? `${evidence.length} evidence evaluation${evidence.length === 1 ? "" : "s"} logged`
          : "Awaiting first evidence submission",
        icon: FileCheck2,
      },
      {
        num: 3,
        title: "Discover outdated knowledge",
        description:
          "Spot claims that decayed with age or were contradicted and superseded by newer versions.",
        actionLabel: "Review Memories",
        href: "/vault",
        completed: step3Done,
        evidenceText: step3Done
          ? `${attentionQueue.length + supersededMemories.length} outdated or at-risk record(s) found`
          : "No aging or superseded claims detected yet",
        icon: AlertTriangle,
      },
      {
        num: 4,
        title: "Investigate affected decisions",
        description:
          "See which workflows, services, or engineering decisions rely on stale or contradicted memories.",
        actionLabel: "Review Impact",
        href: "/impact",
        completed: step4Done,
        evidenceText: step4Done
          ? `${exposedDecisions.length} exposed decision(s) · ${graph.edges.length} links mapped`
          : "No decision dependencies mapped yet",
        icon: Network,
      },
      {
        num: 5,
        title: "Run collaborative agent analysis",
        description:
          "Dispatch Tom and Jerry via Band.ai to cross-check claims and trace multi-hop downstream exposure.",
        actionLabel: "Run Agent Analysis",
        href: "/evidence#collaboration",
        completed: step5Done,
        evidenceText: step5Done
          ? `${collaborations.filter((c) => c.status === "completed").length} completed agent review(s)`
          : "No completed Band collaboration yet",
        icon: Bot,
      },
      {
        num: 6,
        title: "Explore how EXPIRY learns",
        description:
          "Review how Hindsight experiences shorten or lengthen verification cadences per category.",
        actionLabel: "Open Learning Lab",
        href: "/learning",
        completed: step6Done,
        evidenceText: step6Done
          ? `${learningProfiles.length} adaptive category profile(s)`
          : "No calibration runs recorded yet",
        icon: BrainCircuit,
      },
      {
        num: 7,
        title: "Ask a trust-aware question",
        description:
          "Query Hindsight with PostgreSQL reconciliation so superseded claims are filtered out automatically.",
        actionLabel: "Ask Trust Query",
        href: "/trust",
        completed: trustQueryRan,
        evidenceText: trustQueryRan
          ? "Verified trust query executed"
          : "Run a question in Trust Query",
        icon: SearchCheck,
      },
    ];
  }, [
    memories,
    evidence,
    exposedDecisions,
    graph.edges.length,
    collaborations,
    learningProfiles,
    learningHistory.length,
    attentionQueue.length,
    supersededMemories.length,
    trustQueryRan,
  ]);

  const completedSteps = journeySteps.filter((s) => s.completed);
  const incompleteSteps = journeySteps.filter((s) => !s.completed);
  const completedStepsCount = completedSteps.length;
  const nextStep = incompleteSteps[0] || journeySteps[0];

  // Action-first recommendation derived strictly from live state
  const recommendedAction = useMemo(() => {
    if (memories.length === 0) {
      return {
        eyebrow: "Recommended First Step",
        title: "Record your first claim or launch the Payment API walkthrough",
        body: "Start by capturing a real fact in Memory Vault, or open Demo Studio to watch how EXPIRY handles an API deprecation from ingestion to future simulation.",
        primaryLabel: "Create Your First Memory",
        primaryHref: "/add-memory",
        secondaryLabel: "Try Demo Studio",
        secondaryHref: "/demo",
      };
    }
    if (attentionQueue.length > 0) {
      const top = attentionQueue[0];
      return {
        eyebrow: "Immediate Attention Needed",
        title: `Review "${top.title.replace(/^FICTIONAL DEMO:\s*/i, "")}"`,
        body: `This ${top.category} claim is currently ${top.status.replace(/_/g, " ")} (validity ${top.validity_score}%). Verify whether it still holds true or supersede it with fresh evidence.`,
        primaryLabel: "Inspect in Memory Vault",
        primaryHref: `/vault?memory=${encodeURIComponent(top.id)}`,
        secondaryLabel: "Challenge with Evidence",
        secondaryHref: "/evidence",
      };
    }
    if (exposedDecisions.length > 0) {
      return {
        eyebrow: "Downstream Decision Exposure",
        title: `${exposedDecisions.length} active decision${exposedDecisions.length === 1 ? "" : "s"} rely on updated or aging knowledge`,
        body: `Decisions like "${exposedDecisions[0].title}" are flagged at risk by dependency changes. Inspect impact paths and coordinate updates.`,
        primaryLabel: "Review Affected Decisions",
        primaryHref: "/impact",
        secondaryLabel: "Ask Trust Query",
        secondaryHref: "/trust",
      };
    }
    return {
      eyebrow: `Next Guided Milestone — Step ${nextStep.num} of 7`,
      title: nextStep.title,
      body: nextStep.description,
      primaryLabel: nextStep.actionLabel,
      primaryHref: nextStep.href,
      secondaryLabel: "Simulate Future Expiry",
      secondaryHref: "/simulator",
    };
  }, [memories, attentionQueue, exposedDecisions, nextStep]);

  return (
    <div className="space-y-8">
      {/* Seamlessly Blended Hero: Zero card box, organic neural strata flowing into ivory canvas */}
      <section className="overview-hero">
        <div className="overview-hero-copy">
          <div className="eyebrow-label">Temporal Knowledge Intelligence</div>
          <h1 className="overview-hero-title">
            Even knowledge
            <br />
            has an <em>expiry date.</em>
          </h1>
          <p className="overview-hero-sub">
            EXPIRY detects aging claims, catches contradictory evidence before it corrupts downstream
            decisions, and teaches AI memory systems when to re-verify.
          </p>
          <div className="flex flex-wrap items-center gap-3.5">
            <a href="#guided-journey" className="btn btn-primary">
              <Compass size={18} />
              Get Started
            </a>
            <Link href={nextStep.href} className="btn">
              <Sparkles size={18} className="text-[#704553]" />
              {completedStepsCount > 0 && completedStepsCount < 7
                ? `Resume Journey · Step ${nextStep.num}`
                : "Try Guided Demo"}
            </Link>
            <Link
              href="/add-memory"
              className="inline-flex items-center gap-1.5 px-2 py-2 text-[16px] font-semibold text-[#704553] hover:underline"
            >
              Add Memory <ArrowRight size={16} />
            </Link>
          </div>
        </div>

        <HeroArtwork
          src="/visuals/hero-neural-palimpsest.png"
          alt="Flowing organic neural strata sculpture emerging from warm ivory"
          variant="hero"
        />
      </section>

      <HowItWorksCard
        guide={{
          title: "How EXPIRY Works",
          whatItDoes:
            "Continuously evaluates whether AI memories are valid, aging, contradicted, or putting downstream decisions at risk.",
          whyItMatters:
            "Static vector stores keep returning stale or invalidated facts long after changelogs, policies, or deadlines shift.",
          howToUse: [
            "Record claims in Memory Vault with source reliability and a revalidation cadence.",
            "Test incoming facts in Evidence Centre or dispatch Tom & Jerry for collaborative review.",
            "Follow the 7-step Guided Journey below or inspect technical telemetry in Knowledge Overview.",
          ],
          whatHappensNext:
            "Superseded facts stay auditable while trusted queries and downstream impact alerts update automatically.",
          nextStepLabel: "Start Step 1: Add Memory",
          nextStepHref: "/add-memory",
        }}
      />

      <ErrorBanner message={error} />
      <SuccessBanner message={feedback} />

      {/* Action-First Split: Recommended Next Action + Requires Attention */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-[1.15fr_1fr]">
        <div className="interactive-card flex flex-col justify-between p-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="eyebrow-label">{recommendedAction.eyebrow}</span>
              <span className="font-mono-tabular rounded-full border border-[#d4c6bf] bg-[#faf7f4] px-3 py-1 text-[13px] font-medium text-[#534750]">
                {completedStepsCount}/7 milestones active
              </span>
            </div>
            <h2 className="editorial-section-title mt-3">{recommendedAction.title}</h2>
            <p className="mt-3 text-[16.5px] leading-relaxed text-[#534750]">
              {recommendedAction.body}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3 pt-2">
            <Link href={recommendedAction.primaryHref} className="btn btn-primary">
              {recommendedAction.primaryLabel}
              <ArrowRight size={17} />
            </Link>
            <Link href={recommendedAction.secondaryHref} className="btn">
              {recommendedAction.secondaryLabel}
            </Link>
          </div>
        </div>

        <div className="surface-card flex flex-col justify-between overflow-hidden">
          <SectionHead
            title={`Requires Your Attention (${attentionQueue.length + exposedDecisions.length})`}
            subtitle="Aging claims and at-risk decisions needing human or agent review"
            right={
              <Link href="/vault" className="text-[14.5px] font-semibold text-[#704553] hover:underline">
                Open Vault →
              </Link>
            }
          />
          <div className="flex-1 divide-y divide-[#e3d7d1]">
            {attentionQueue.length === 0 && exposedDecisions.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
                <CheckCircle2 size={28} className="text-[#4d6b45]" />
                <div className="mt-3 text-[18px] font-semibold text-[#261e25]">
                  All active knowledge is currently healthy
                </div>
                <p className="mt-1.5 max-w-md text-[15.5px] text-[#685c63]">
                  Introduce contradictory evidence in Evidence Centre or preview future expiration in
                  Time Simulator.
                </p>
              </div>
            ) : (
              <>
                {attentionQueue.slice(0, 3).map((m) => (
                  <div
                    key={m.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 hover:bg-[#faf7f4]"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/vault?memory=${encodeURIComponent(m.id)}`}
                        className="block truncate text-[16.5px] font-semibold text-[#261e25] hover:text-[#704553]"
                      >
                        {formatMemoryTitle(m.title).replace(/^FICTIONAL DEMO:\s*/i, "")}
                      </Link>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                        <StatusPill value={m.status} />
                        <span className="text-[14px] text-[#685c63]">
                          {m.category} · Validity {m.validity_score}%
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={validatingId === m.id}
                      onClick={() => handleQuickValidate(m.id)}
                      className="btn btn-sm shrink-0"
                    >
                      {validatingId === m.id ? "Verifying…" : "Verify Valid"}
                    </button>
                  </div>
                ))}
                {exposedDecisions.slice(0, 2).map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-3 bg-[#fbf2e2]/45 px-6 py-4"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[16px] font-semibold text-[#261e25]">
                        Decision: {d.title}
                      </div>
                      <div className="mt-1 flex items-center gap-2.5">
                        <StatusPill value={d.status} />
                        <span className="text-[14px] text-[#685c63]">
                          Impacted by outdated upstream knowledge
                        </span>
                      </div>
                    </div>
                    <Link href="/impact" className="btn btn-sm shrink-0">
                      Review Impact
                    </Link>
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Guided 7-Step Action Journey (Backed strictly by real state) */}
      <section id="guided-journey" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="eyebrow-label">Interactive Walkthrough · {completedStepsCount} of 7 Complete</div>
            <h2 className="editorial-section-title mt-1">Guided Knowledge Journey</h2>
            <p className="mt-1 text-[16px] text-[#534750]">
              Progress updates dynamically from live PostgreSQL, Hindsight, and Band.ai records.
            </p>
          </div>
          <Link href="/demo" className="btn btn-sm">
            <FlaskConical size={16} className="text-[#704553]" />
            Or Run Automated Payment API Story
          </Link>
        </div>

        {/* Dominant Next Recommended Step Card */}
        {completedStepsCount < 7 && (
          <div className="rounded-2xl border-[2.5px] border-[#704553] bg-[#fffcfa] p-7 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full bg-[#704553] px-3.5 py-1 text-[13px] font-semibold text-white">
                    <nextStep.icon size={15} />
                    Next Recommended Step · Step {nextStep.num} of 7
                  </span>
                  <span className="text-[14px] font-medium text-[#685c63]">
                    {nextStep.evidenceText}
                  </span>
                </div>
                <h3 className="font-serif-editorial mt-3 text-[30px] leading-tight text-[#261e25]">
                  {nextStep.title}
                </h3>
                <p className="mt-2 text-[17px] leading-relaxed text-[#534750]">
                  {nextStep.description}
                </p>
              </div>
              <Link href={nextStep.href} className="btn btn-primary shrink-0">
                {nextStep.actionLabel}
                <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        )}

        {/* Remaining Incomplete Steps (if more than the spotlight step) */}
        {incompleteSteps.filter((s) => s.num !== nextStep.num).length > 0 && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {incompleteSteps
              .filter((s) => s.num !== nextStep.num)
              .map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="interactive-card flex flex-col justify-between p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full border border-[#d4c6bf] bg-[#faf7f4] px-3 py-1 text-[13px] font-semibold text-[#704553]">
                          <Icon size={15} />
                          Step {step.num}
                        </span>
                        <StatusPill value="active" />
                      </div>
                      <h3 className="mt-3 text-[20px] font-semibold leading-snug text-[#261e25]">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-[15.5px] leading-relaxed text-[#534750]">
                        {step.description}
                      </p>
                    </div>
                    <div className="mt-5 border-t border-[#e7ddd7] pt-3.5">
                      <div className="mb-3 text-[13.5px] font-medium text-[#685c63]">
                        {step.evidenceText}
                      </div>
                      <Link href={step.href} className="btn btn-sm w-full">
                        {step.actionLabel}
                        <ArrowRight size={15} />
                      </Link>
                    </div>
                  </div>
                );
              })}
          </div>
        )}

        {/* Collapsible Completed Steps (always keeps direct access to every step's action) */}
        {completedSteps.length > 0 && (
          <div className="surface-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <CheckCircle2 size={20} className="text-[#4d6b45]" />
                <div>
                  <div className="text-[17px] font-semibold text-[#261e25]">
                    Completed Steps ({completedSteps.length})
                  </div>
                  <div className="text-[14px] text-[#685c63]">
                    Quickly revisit any finished milestone or expand for full details.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCompletedOpen((v) => !v)}
                aria-expanded={completedOpen}
                className="btn btn-sm"
              >
                {completedOpen ? (
                  <>
                    Collapse Details <ChevronUp size={15} />
                  </>
                ) : (
                  <>
                    Expand Details <ChevronDown size={15} />
                  </>
                )}
              </button>
            </div>

            {/* Always-accessible quick action pills even when collapsed */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[#e7ddd7] bg-[#faf7f4] px-6 py-3">
              {completedSteps.map((step) => (
                <Link
                  key={step.num}
                  href={step.href}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#adc3a6] bg-[#edf4eb] px-3.5 py-1 text-[13.5px] font-semibold text-[#365030] hover:border-[#4d6b45]"
                >
                  <CheckCircle2 size={14} />
                  <span>
                    Step {step.num}: {step.actionLabel}
                  </span>
                </Link>
              ))}
            </div>

            {completedOpen && (
              <div className="grid grid-cols-1 gap-4 border-t border-[#e7ddd7] bg-[#fffcfa] p-5 md:grid-cols-2 xl:grid-cols-3">
                {completedSteps.map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.num}
                      className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-tabular inline-flex items-center gap-1.5 rounded-full border border-[#d4c6bf] bg-white px-3 py-1 text-[13px] font-semibold text-[#704553]">
                            <Icon size={15} />
                            Step {step.num}
                          </span>
                          <StatusPill value="completed" />
                        </div>
                        <h3 className="mt-3 text-[19px] font-semibold text-[#261e25]">
                          {step.title}
                        </h3>
                        <p className="mt-1.5 text-[15px] leading-relaxed text-[#534750]">
                          {step.description}
                        </p>
                      </div>
                      <div className="mt-4 border-t border-[#e3d7d1] pt-3">
                        <div className="mb-2.5 text-[13.5px] font-medium text-[#4d6b45]">
                          {step.evidenceText}
                        </div>
                        <Link href={step.href} className="btn btn-sm w-full">
                          {step.actionLabel} <ArrowRight size={15} />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Progressive Disclosure: Knowledge Overview (Numerical metrics, Graph, Lifecycle, Schedule, Activity) */}
      <DisclosureSection
        title="View Knowledge Overview"
        subtitle="Expand numerical metrics, the Cognitive Knowledge Cortex graph, memory lifecycle projection, verification schedule, and recent activity."
        badge={`${totalMemories} memories · ${graph.edges.length} links`}
        icon={<Activity size={20} />}
        open={overviewOpen}
        onToggle={setOverviewOpen}
      >
        <div className="space-y-6">
          {/* 6-Column Metric Instrument */}
          <section className="kpi-strip" aria-label="Memory Health Metrics">
            <div className="kpi-cell">
              <div className="kpi-label">Total Memories</div>
              <div className="kpi-value-row">
                <span className="kpi-value">{totalMemories}</span>
                <span className="kpi-meta">
                  {Object.keys(dashboard?.category_distribution || {}).length} cats
                </span>
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-label">
                <span>Valid</span>
                <span className="h-2.5 w-2.5 rounded-full bg-[#4d6b45]" />
              </div>
              <div className="kpi-value-row">
                <span className="kpi-value text-[#4d6b45]">{validCount}</span>
                <span className="kpi-meta">{pctOf(validCount)}</span>
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-label">
                <span>At Risk</span>
                <span className="h-2.5 w-2.5 rounded-full bg-[#8f6728]" />
              </div>
              <div className="kpi-value-row">
                <span className="kpi-value text-[#8f6728]">{riskCount}</span>
                <span className="kpi-meta">{pctOf(riskCount)}</span>
              </div>
            </div>
            <div className="kpi-cell">
              <div className="kpi-label">
                <span>Expired &amp; Superseded</span>
                <span className="h-2.5 w-2.5 rounded-full bg-[#923c40]" />
              </div>
              <div className="kpi-value-row">
                <span className="kpi-value text-[#923c40]">{expiredOrSuperseded}</span>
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

          {/* Cortex Graph + Lifecycle */}
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,2fr)_370px]">
            <OverviewCortex
              nodes={graph.nodes}
              edges={graph.edges}
              onBackfill={handleBackfill}
              backfilling={backfilling}
            />
            <MemoryLifecyclePanel memories={memories} />
          </section>

          {/* Bottom 3-Column Observatory Row */}
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <div className="surface-card overflow-hidden">
              <SectionHead title="Knowledge Health" subtitle="PostgreSQL status distribution" />
              <div className="space-y-3.5 p-5">
                {totalMemories === 0 ? (
                  <div className="py-4 text-center text-[15px] text-[#685c63]">No memories yet.</div>
                ) : (
                  HEALTH_ORDER.filter((k) => (counts[k] ?? 0) > 0 || k === "valid").map((status) => {
                    const count = counts[status] ?? 0;
                    const pct = totalMemories > 0 ? Math.round((count / totalMemories) * 100) : 0;
                    return (
                      <div
                        key={status}
                        className="grid grid-cols-[115px_1fr_46px] items-center gap-3 text-[15px]"
                      >
                        <span className="capitalize text-[#534750]">
                          {status.replace(/_/g, " ")}
                        </span>
                        <div className="h-3 overflow-hidden rounded-full bg-[#eee6df]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${pct}%`,
                              backgroundColor: HEALTH_COLORS[status] || "#ad8793",
                            }}
                          />
                        </div>
                        <span className="font-mono-tabular text-right text-[14px] font-semibold text-[#261e25]">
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
                  <Link
                    href="/learning"
                    className="text-[14px] font-semibold text-[#704553] hover:underline"
                  >
                    Policies
                  </Link>
                }
              />
              <div className="divide-y divide-[#d4c6bf]">
                {upcoming.length === 0 ? (
                  <div className="px-5 py-6 text-center text-[15px] text-[#685c63]">
                    No upcoming verifications scheduled.
                  </div>
                ) : (
                  upcoming.slice(0, 4).map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <Link
                          href={`/vault?memory=${encodeURIComponent(item.id)}`}
                          className="block truncate text-[15px] font-semibold text-[#261e25] hover:text-[#704553]"
                        >
                          {formatMemoryTitle(item.title)}
                        </Link>
                        <div className="text-[13.5px] text-[#685c63]">
                          {formatShortDate(item.next_verification)}
                        </div>
                      </div>
                      <span className="font-mono-tabular shrink-0 rounded-md border border-[#d4c6bf] bg-[#faf7f4] px-2.5 py-1 text-[13px] font-medium text-[#534750]">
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
                    className="inline-flex items-center gap-1 text-[14px] font-semibold text-[#704553] hover:underline"
                  >
                    Evidence <ArrowRight size={14} />
                  </Link>
                }
              />
              <div className="divide-y divide-[#d4c6bf]">
                {activity.length === 0 ? (
                  <div className="flex flex-col items-center px-5 py-6 text-center">
                    <ShieldAlert size={20} className="text-[#ad8793]" />
                    <div className="mt-2 text-[15px] text-[#685c63]">No events recorded yet.</div>
                  </div>
                ) : (
                  activity.slice(0, 4).map((evt) => (
                    <div key={evt.id} className="px-5 py-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <StatusPill value={evt.validation_outcome} />
                        <span className="font-mono-tabular text-[13px] text-[#685c63]">
                          {formatDateTime(evt.timestamp)}
                        </span>
                      </div>
                      <div className="mt-2 truncate text-[14.5px] text-[#534750]">
                        {evt.reason || `${evt.previous_status || "—"} → ${evt.resulting_status}`}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        </div>
      </DisclosureSection>
    </div>
  );
}
