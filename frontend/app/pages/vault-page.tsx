"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Edit3,
  FileCheck2,
  History,
  Layers,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Table2,
  X,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  EvidenceRecord,
  MemoryDetail,
  MemoryRecord,
  ValidationEventRecord,
} from "../lib/types";
import { CollaborationPanel } from "../components/collaboration-panel";
import {
  DisclosureSection,
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  SuccessBanner,
  formatDateTime,
  formatMemoryTitle,
  formatShortDate,
} from "../components/ui";

const STATUS_TABS = ["all", "valid", "at_risk", "expired", "superseded", "unverified"];

export function VaultPage() {
  const searchParams = useSearchParams();
  const initialMemoryParam = searchParams.get("memory");

  const [items, setItems] = useState<MemoryRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialMemoryParam);
  const [detail, setDetail] = useState<MemoryDetail | null>(null);
  const [evidenceHistory, setEvidenceHistory] = useState<EvidenceRecord[]>([]);
  const [validationHistory, setValidationHistory] = useState<ValidationEventRecord[]>([]);

  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  // Interactive First-Memory Tutorial state (never blocks normal usage)
  const [showFirstTutorial, setShowFirstTutorial] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "",
    content: "",
    category: "general",
    subject: "",
    predicate: "",
    value: "",
    source: "",
    source_reliability: 50,
    revalidation_interval_days: 30,
  });

  const loadMemories = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await expiryApi.memories(200);
      const list = res.items || [];
      setItems(list);
      setSelectedId((prev) =>
        prev && list.some((m) => m.id === prev) ? prev : list[0]?.id || null
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load memories.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    expiryApi
      .memories(200)
      .then((res) => {
        if (!active) return;
        const list = res.items || [];
        setItems(list);
        setSelectedId((prev) => (prev && list.some((m) => m.id === prev) ? prev : list[0]?.id || null));
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load memories.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const loadInspector = useCallback(async (id: string) => {
    try {
      const [memDetail, evRes, histRes] = await Promise.all([
        expiryApi.memoryDetail(id),
        expiryApi.evidenceList(id).catch(() => ({ items: [] })),
        expiryApi.learningHistory().catch(() => ({ items: [] })),
      ]);
      setDetail(memDetail);
      setEvidenceHistory(evRes.items || []);
      setValidationHistory((histRes.items || []).filter((e) => e.memory_id === id));
      setEditForm({
        title: memDetail.title,
        content: memDetail.content,
        category: memDetail.category,
        subject: memDetail.subject || "",
        predicate: memDetail.predicate || "",
        value: memDetail.value || "",
        source: memDetail.source || "",
        source_reliability: memDetail.source_reliability ?? 50,
        revalidation_interval_days: memDetail.revalidation_interval_days ?? 30,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load memory inspector.");
    }
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;
    Promise.all([
      expiryApi.memoryDetail(selectedId),
      expiryApi.evidenceList(selectedId).catch(() => ({ items: [] })),
      expiryApi.learningHistory().catch(() => ({ items: [] })),
    ])
      .then(([memDetail, evRes, histRes]) => {
        if (!active) return;
        setEditing(false);
        setDetail(memDetail);
        setEvidenceHistory(evRes.items || []);
        setValidationHistory((histRes.items || []).filter((e) => e.memory_id === selectedId));
        setEditForm({
          title: memDetail.title,
          content: memDetail.content,
          category: memDetail.category,
          subject: memDetail.subject || "",
          predicate: memDetail.predicate || "",
          value: memDetail.value || "",
          source: memDetail.source || "",
          source_reliability: memDetail.source_reliability ?? 50,
          revalidation_interval_days: memDetail.revalidation_interval_days ?? 30,
        });
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load memory inspector.");
      });
    return () => {
      active = false;
    };
  }, [selectedId]);

  const categories = useMemo(
    () => Array.from(new Set(items.map((m) => m.category))).sort(),
    [items]
  );

  const statusCounts = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    items.forEach((m) => {
      map[m.status] = (map[m.status] || 0) + 1;
    });
    return map;
  }, [items]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((m) => {
      if (statusFilter !== "all" && m.status !== statusFilter) return false;
      if (categoryFilter !== "all" && m.category !== categoryFilter) return false;
      if (!q) return true;
      return `${m.title} ${m.content} ${m.category} ${m.subject || ""} ${m.value || ""} ${m.source || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [items, statusFilter, categoryFilter, query]);

  const versionChain = useMemo(() => {
    if (!detail) return [];
    const chain: MemoryRecord[] = [];
    const byId = new Map(items.map((m) => [m.id, m]));
    const findParent = (targetId: string) => items.find((m) => m.superseded_by === targetId);
    let cursor: MemoryRecord | undefined = detail;
    const seen = new Set<string>();
    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      chain.unshift(cursor);
      cursor = findParent(cursor.id);
    }
    let nextId = detail.superseded_by;
    while (nextId && !seen.has(nextId)) {
      seen.add(nextId);
      const next = byId.get(nextId);
      if (!next) break;
      chain.push(next);
      nextId = next.superseded_by;
    }
    return chain;
  }, [detail, items]);

  async function handleValidate(outcome: "success" | "failure") {
    if (!detail) return;
    setActionBusy(`validate-${outcome}`);
    setError("");
    setFeedback("");
    try {
      const res = await expiryApi.validateMemory(
        detail.id,
        outcome,
        outcome === "success" ? "Verified in Memory Vault" : "Flagged at-risk in Memory Vault"
      );
      setFeedback(
        res.duplicate
          ? "Equivalent validation event already recorded within the last 5 minutes."
          : `Memory status updated to ${res.memory.status}.`
      );
      await Promise.all([loadMemories(), loadInspector(detail.id)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Validation failed.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSync() {
    if (!detail) return;
    setActionBusy("sync");
    setError("");
    setFeedback("");
    try {
      const res = await expiryApi.syncMemory(detail.id);
      setFeedback(`Hindsight synchronization: ${res.sync_status}.`);
      await Promise.all([loadMemories(), loadInspector(detail.id)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Hindsight sync failed.");
    } finally {
      setActionBusy(null);
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!detail) return;
    setActionBusy("save");
    setError("");
    setFeedback("");
    try {
      await expiryApi.patchMemory(detail.id, {
        ...editForm,
        subject: editForm.subject || null,
        predicate: editForm.predicate || null,
        value: editForm.value || null,
        source: editForm.source || null,
      });
      setEditing(false);
      setFeedback("Memory record updated.");
      await Promise.all([loadMemories(), loadInspector(detail.id)]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update memory.");
    } finally {
      setActionBusy(null);
    }
  }

  const FIRST_MEMORY_LESSONS = [
    {
      title: "What makes a Memory different from plain text?",
      body: "An EXPIRY memory captures a structured factual claim (Subject → Predicate → Value) paired with a source reliability score and a scheduled revalidation interval.",
    },
    {
      title: "Why Validity Decays Over Time",
      body: "Software APIs, policies, and schedules age. Even without new contradictions, validity declines as a claim nears or passes its revalidation date.",
    },
    {
      title: "How Validation Teaches EXPIRY",
      body: "Clicking 'Verify Valid' or 'Flag At-Risk' retains an outcome in Hindsight Cloud, helping EXPIRY automatically adjust future check cadences for similar categories.",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Authoritative Knowledge Repository"
        title="Memory Vault"
        subtitle="A memory is a tracked claim with a shelf life, provenance, and version history. Create new memories, review existing facts, and confirm what is still true."
        artworkSrc="/visuals/vault-archival-layers.png"
        artworkAlt="Organic layered archival strata woven with microscopic neural filaments"
        actions={
          <>
            <Link href="/add-memory" className="btn btn-primary">
              <Plus size={18} />
              Add Memory
            </Link>
            <a href="#memory-explorer" className="btn">
              <Layers size={18} className="text-[#704553]" />
              Review Existing Memories
            </a>
            {detail && detail.status !== "superseded" && (
              <button
                type="button"
                disabled={actionBusy !== null}
                onClick={() => handleValidate("success")}
                className="btn"
              >
                <CheckCircle2 size={18} className="text-[#4d6b45]" />
                {actionBusy === "validate-success" ? "Validating…" : "Validate Knowledge"}
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowFirstTutorial((v) => !v)}
              className="btn"
            >
              <Sparkles size={17} className="text-[#704553]" />
              {showFirstTutorial ? "Hide First-Memory Tutorial" : "Interactive First-Memory Tutorial"}
            </button>
          </>
        }
        tutorial={{
          title: "How Memory Vault Works",
          whatItDoes:
            "Stores, versions, and monitors every factual claim your AI depends on, paired with its Hindsight synchronization state.",
          whyItMatters:
            "Instead of letting outdated statements linger silently, every claim tracks who asserted it, when it expires, and what superseded it.",
          howToUse: [
            "Click 'Add Memory' to record a structured claim or select any record below.",
            "Review its plain-English statement, validity score, and version lineage.",
            "Confirm 'Verify Valid' if accurate, 'Flag At-Risk' if uncertain, or challenge it in Evidence Centre.",
          ],
          whatHappensNext:
            "Your validation is logged in PostgreSQL and Hindsight, updating future revalidation timing.",
          nextStepLabel: "Continue to Evidence Centre",
          nextStepHref: "/evidence",
        }}
      />

      {/* Interactive First-Memory Tutorial */}
      {showFirstTutorial && (
        <section className="interactive-card selected p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="eyebrow-label">
                First-Memory Walkthrough · Lesson {tutorialStep + 1} of {FIRST_MEMORY_LESSONS.length}
              </span>
              <h2 className="editorial-section-title mt-1">
                {FIRST_MEMORY_LESSONS[tutorialStep].title}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setShowFirstTutorial(false)}
              className="btn btn-sm"
            >
              <X size={15} />
              Close
            </button>
          </div>
          <p className="mt-3 max-w-3xl text-[16.5px] leading-relaxed text-[#534750]">
            {FIRST_MEMORY_LESSONS[tutorialStep].body}
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e3d7d1] pt-4">
            <div className="flex gap-2">
              {FIRST_MEMORY_LESSONS.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setTutorialStep(i)}
                  className={`rounded-full px-3.5 py-1 text-[13.5px] font-semibold transition ${
                    tutorialStep === i
                      ? "bg-[#704553] text-white"
                      : "border border-[#d4c6bf] bg-[#faf7f4] text-[#534750]"
                  }`}
                >
                  Lesson {i + 1}
                </button>
              ))}
            </div>
            <div className="flex gap-2.5">
              {tutorialStep < FIRST_MEMORY_LESSONS.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setTutorialStep((s) => s + 1)}
                  className="btn btn-primary btn-sm"
                >
                  Next Lesson <ArrowRight size={15} />
                </button>
              ) : (
                <Link href="/add-memory" className="btn btn-primary btn-sm">
                  Create Your First Memory <Plus size={15} />
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      <ErrorBanner message={error} />
      <SuccessBanner message={feedback} />

      {/* Search & Filter Strip */}
      <section
        id="memory-explorer"
        className="surface-card flex flex-wrap items-center justify-between gap-4 px-5 py-4"
      >
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.filter(
            (s) =>
              s === "all" ||
              (statusCounts[s] || 0) > 0 ||
              ["valid", "at_risk", "expired", "superseded"].includes(s)
          ).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`filter-pill capitalize ${statusFilter === s ? "active" : ""}`}
            >
              {s.replace(/_/g, " ")} ({statusCounts[s] || 0})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="field-select !w-auto capitalize"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="relative w-72">
            <Search
              size={17}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#685c63]"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search memories by claim…"
              className="field-input !pl-10"
            />
          </div>
        </div>
      </section>

      {/* Action-First Split: Human-Readable Memory Cards + Record Inspector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_460px]">
        <section className="space-y-3.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[22px] font-semibold text-[#261e25]">
              Stored Knowledge Claims ({filtered.length})
            </h2>
            <button type="button" onClick={loadMemories} className="btn btn-sm">
              <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>

          {!loading && filtered.length === 0 ? (
            <div className="surface-card p-10 text-center">
              <div className="text-[19px] font-semibold text-[#261e25]">
                No memories match your active filters
              </div>
              <p className="mt-2 text-[15.5px] text-[#685c63]">
                Clear search filters or record a new memory claim to get started.
              </p>
              <Link href="/add-memory" className="btn btn-primary mt-5">
                <Plus size={17} /> Add Memory
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((m) => {
                const isSelected = selectedId === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedId(m.id)}
                    className={`interactive-card w-full p-5 text-left ${
                      isSelected ? "selected bg-[#fdfaf7]" : ""
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <StatusPill value={m.status} />
                          <span className="font-mono-tabular rounded-md border border-[#d4c6bf] bg-[#faf7f4] px-2.5 py-0.5 text-[13px] font-medium text-[#534750]">
                            Rev {m.version}
                          </span>
                          {m.value && (
                            <span className="font-mono-tabular rounded-md border border-[#cbb3cb] bg-[#f3ebf4] px-2.5 py-0.5 text-[13px] font-semibold text-[#704553]">
                              Claim: {m.value}
                            </span>
                          )}
                          <span className="text-[13.5px] capitalize text-[#685c63]">
                            {m.category}
                          </span>
                        </div>
                        <h3 className="mt-2.5 text-[19px] font-semibold leading-snug text-[#261e25]">
                          {formatMemoryTitle(m.title)}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-[15.5px] leading-relaxed text-[#534750]">
                          {m.content}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="font-mono-tabular text-[22px] font-semibold text-[#261e25]">
                          {m.validity_score ?? "—"}%
                        </div>
                        <div className="text-[13px] text-[#685c63]">
                          Next: {formatShortDate(m.next_verification_at)}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Detailed Inspector */}
        <aside className="surface-card flex h-fit flex-col overflow-hidden xl:sticky xl:top-24">
          <SectionHead
            title="Memory Inspector"
            subtitle={
              detail
                ? `Revision ${detail.version}${detail.value ? ` · Claim: ${detail.value}` : ""} · ${detail.category}`
                : "Select a claim to inspect"
            }
            right={
              detail && (
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="btn btn-sm"
                >
                  {editing ? <X size={15} /> : <Edit3 size={15} />}
                  {editing ? "Cancel" : "Edit"}
                </button>
              )
            }
          />

          {!detail ? (
            <div className="p-8 text-center text-[15.5px] text-[#685c63]">
              Select any memory claim on the left to inspect its validity, provenance, and version
              genealogy.
            </div>
          ) : editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-4 p-5">
              <div>
                <label className="field-label">Title</label>
                <input
                  className="field-input"
                  value={editForm.title}
                  onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="field-label">Claim</label>
                <textarea
                  className="field-textarea !min-h-[96px]"
                  value={editForm.content}
                  onChange={(e) => setEditForm((f) => ({ ...f, content: e.target.value }))}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="field-label">Category</label>
                  <input
                    className="field-input"
                    value={editForm.category}
                    onChange={(e) => setEditForm((f) => ({ ...f, category: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label">Subject</label>
                  <input
                    className="field-input"
                    value={editForm.subject}
                    onChange={(e) => setEditForm((f) => ({ ...f, subject: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label">Predicate</label>
                  <input
                    className="field-input"
                    value={editForm.predicate}
                    onChange={(e) => setEditForm((f) => ({ ...f, predicate: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label">Value</label>
                  <input
                    className="field-input"
                    value={editForm.value}
                    onChange={(e) => setEditForm((f) => ({ ...f, value: e.target.value }))}
                  />
                </div>
                <div>
                  <label className="field-label">Reliability (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    className="field-input"
                    value={editForm.source_reliability}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, source_reliability: Number(e.target.value) }))
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Interval (days)</label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    className="field-input"
                    value={editForm.revalidation_interval_days}
                    onChange={(e) =>
                      setEditForm((f) => ({
                        ...f,
                        revalidation_interval_days: Number(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={actionBusy === "save"}
                className="btn btn-primary w-full"
              >
                <Save size={16} />
                {actionBusy === "save" ? "Saving…" : "Save Changes"}
              </button>
            </form>
          ) : (
            <div className="space-y-5 p-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill value={detail.status} />
                  <StatusPill value={detail.sync_status} />
                  <span className="font-mono-tabular rounded-full border border-[#d4c6bf] bg-[#faf7f4] px-3 py-0.5 text-[13px] font-medium text-[#534750]">
                    Revision {detail.version}
                  </span>
                </div>
                <h2 className="font-serif-editorial mt-3 text-[28px] leading-tight text-[#261e25]">
                  {formatMemoryTitle(detail.title)}
                </h2>
                <p className="mt-2 text-[16px] leading-relaxed text-[#534750]">
                  {detail.content}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4">
                <div>
                  <div className="text-[13px] font-medium text-[#685c63]">Stored Validity</div>
                  <div className="font-mono-tabular mt-1 text-[20px] font-semibold text-[#261e25]">
                    {detail.validity_score}%
                  </div>
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[#685c63]">Live Engine</div>
                  <div className="font-mono-tabular mt-1 text-[20px] font-semibold text-[#704553]">
                    {detail.expiry?.validity_score ?? detail.validity_score}%
                  </div>
                </div>
                <div>
                  <div className="text-[13px] font-medium text-[#685c63]">Next Check</div>
                  <div className="font-mono-tabular mt-1.5 text-[14px] font-semibold text-[#261e25]">
                    {formatShortDate(detail.next_verification_at)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#d4c6bf] bg-[#fffcfa] p-4">
                <div className="text-[13px] font-semibold uppercase tracking-[0.11em] text-[#685c63]">
                  Provenance &amp; Structured Claim
                </div>
                <div className="mt-1.5 text-[15.5px] font-medium text-[#261e25]">
                  {detail.source || "Unspecified source"} · {detail.source_reliability}% reliability
                </div>
                {(detail.subject || detail.predicate || detail.value) && (
                  <div className="font-mono-tabular mt-1.5 text-[14px] text-[#534750]">
                    {[detail.subject, detail.predicate, detail.value].filter(Boolean).join(" → ")}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.11em] text-[#685c63]">
                  <History size={15} />
                  Version Lineage ({versionChain.length})
                </div>
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-3.5">
                  {versionChain.map((ver, idx) => {
                    const isCurrent = ver.id === detail.id;
                    return (
                      <React.Fragment key={ver.id}>
                        {idx > 0 && <span className="h-[2px] w-4 bg-[#ad8793]" />}
                        <button
                          type="button"
                          onClick={() => setSelectedId(ver.id)}
                          className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-1 text-[13.5px] transition ${
                            isCurrent
                              ? "border-[#704553] bg-[#fffcfa] font-semibold text-[#704553]"
                              : "border-[#d4c6bf] bg-white text-[#534750] hover:border-[#704553]"
                          }`}
                        >
                          <span className="font-mono-tabular">Rev {ver.version}</span>
                          {ver.value && <span>· Claim: {ver.value}</span>}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Primary Validation & Next-Step Actions */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={actionBusy !== null || detail.status === "superseded"}
                  onClick={() => handleValidate("success")}
                  className="btn btn-primary btn-sm"
                >
                  <CheckCircle2 size={15} />
                  {actionBusy === "validate-success" ? "Verifying…" : "Verify Valid"}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null || detail.status === "superseded"}
                  onClick={() => handleValidate("failure")}
                  className="btn btn-sm"
                >
                  <ShieldAlert size={15} className="text-[#8f6728]" />
                  {actionBusy === "validate-failure" ? "Flagging…" : "Flag At-Risk"}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handleSync}
                  className="btn btn-sm"
                >
                  <RefreshCw size={15} className={actionBusy === "sync" ? "animate-spin" : ""} />
                  {actionBusy === "sync" ? "Syncing…" : "Sync Hindsight"}
                </button>
                <Link href="/evidence" className="btn btn-sm">
                  <FileCheck2 size={15} className="text-[#704553]" />
                  Challenge with Evidence
                </Link>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Progressive Disclosure: Full Technical Archive Table + Raw History */}
      <DisclosureSection
        title="View Full Technical Archive Table & Verification History"
        subtitle="Inspect tabular validity scores, IDs, Hindsight sync tags, and chronological validation logs."
        badge={`${filtered.length} rows`}
        icon={<Table2 size={20} />}
      >
        <div className="space-y-6">
          <div className="overflow-x-auto rounded-xl border border-[#d4c6bf]">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b-2 border-[#d4c6bf] bg-[#faf7f4] text-[13px] font-semibold uppercase tracking-[0.09em] text-[#685c63]">
                  <th className="px-4 py-3.5">Claim</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Stored Validity</th>
                  <th className="px-4 py-3.5">Next Check</th>
                  <th className="px-4 py-3.5">Sync</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e3d7d1] text-[15px]">
                {filtered.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedId(m.id)}
                    className={`cursor-pointer transition ${
                      selectedId === m.id ? "bg-[#f5ede7]" : "hover:bg-[#faf7f4]"
                    }`}
                  >
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-[#261e25]">{formatMemoryTitle(m.title)}</div>
                      <div className="mt-0.5 text-[13.5px] capitalize text-[#685c63]">
                        {m.category} · Rev {m.version}
                        {m.value ? ` · Claim: ${m.value}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill value={m.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono-tabular font-semibold">
                      {m.validity_score ?? "—"}%
                    </td>
                    <td className="px-4 py-3.5 font-mono-tabular text-[14px] text-[#534750]">
                      {formatShortDate(m.next_verification_at)}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusPill value={m.sync_status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {detail && (evidenceHistory.length > 0 || validationHistory.length > 0) && (
            <div className="space-y-3">
              <div className="text-[14px] font-semibold uppercase tracking-[0.1em] text-[#685c63]">
                Selected Memory Verification History
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {evidenceHistory.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4 text-[14.5px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill value={ev.contradiction_assessment} />
                      <span className="font-mono-tabular text-[13px] text-[#685c63]">
                        {ev.reliability}% reliability
                      </span>
                    </div>
                    <p className="mt-2 text-[#261e25]">{ev.content}</p>
                  </div>
                ))}
                {validationHistory.map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4 text-[14.5px]"
                  >
                    <StatusPill value={evt.validation_outcome} />
                    <span className="font-mono-tabular text-[13px] text-[#685c63]">
                      {formatDateTime(evt.timestamp)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </DisclosureSection>

      {/* Expandable Band Multi-Agent Review */}
      {detail && (
        <DisclosureSection
          title="Collaborate with Tom & Jerry on This Memory"
          subtitle="Dispatch Band.ai multi-agent knowledge review and downstream dependency assessment for the selected claim."
          badge="Band.ai"
          icon={<Bot size={20} />}
        >
          <CollaborationPanel memoryId={detail.id} memories={items} />
        </DisclosureSection>
      )}
    </div>
  );
}

export function AddMemoryPage() {
  const router = useRouter();
  const [form, setForm] = useState({
    title: "",
    content: "",
    category: "software apis",
    subject: "",
    predicate: "",
    value: "",
    source: "Official documentation",
    source_reliability: 85,
    revalidation_interval_days: 30,
    verified: true,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [created, setCreated] = useState<MemoryRecord | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.title.trim() || !form.content.trim()) {
      setError("Title and content are required.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await expiryApi.createMemory({
        ...form,
        subject: form.subject.trim() || null,
        predicate: form.predicate.trim() || null,
        value: form.value.trim() || null,
        source: form.source.trim() || null,
      });
      setCreated(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create memory.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Step 1 · Knowledge Ingestion"
        title="Add Memory"
        subtitle="Record a factual claim with its source reliability and verification window. EXPIRY tracks when it ages and inherits adaptive learning policies per category."
        artworkSrc="/visuals/vault-archival-layers.png"
        artworkAlt="Organic layered archival strata"
        actions={
          <Link href="/vault" className="btn">
            Back to Memory Vault
          </Link>
        }
        tutorial={{
          title: "How Creating a Memory Works",
          whatItDoes:
            "Stores a verifiable claim in PostgreSQL and retains it in Hindsight Cloud with an initial validity horizon.",
          whyItMatters:
            "Explicit Subject → Predicate → Value triples allow EXPIRY to detect future contradictions automatically.",
          howToUse: [
            "Enter a clear title and plain-English statement of the fact.",
            "Optionally specify Subject, Predicate, and Value (e.g. Payment API / supported version / v2).",
            "Choose source reliability and verification window, then click Create Memory.",
          ],
          whatHappensNext:
            "Your memory becomes active and searchable, ready to be tested against new evidence or projected into future timelines.",
          nextStepLabel: "Continue to Evidence Centre",
          nextStepHref: "/evidence",
        }}
      />

      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className="surface-card mx-auto max-w-4xl p-8">
        <div className="grid grid-cols-1 gap-7 md:grid-cols-2">
          <div className="space-y-4">
            <h2 className="editorial-section-title">Claim &amp; Content</h2>
            <div>
              <label className="field-label">Title *</label>
              <input
                className="field-input"
                required
                placeholder="e.g. Stripe Billing Webhook Signature Version"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
            <div>
              <label className="field-label">Memory Statement *</label>
              <textarea
                className="field-textarea"
                required
                placeholder="State the factual knowledge and context…"
                value={form.content}
                onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="field-label">Category</label>
                <input
                  className="field-input"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                />
              </div>
              <div>
                <label className="field-label">Subject</label>
                <input
                  className="field-input"
                  placeholder="e.g. Payment API"
                  value={form.subject}
                  onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
                />
              </div>
              <div>
                <label className="field-label">Predicate</label>
                <input
                  className="field-input"
                  placeholder="e.g. supported version"
                  value={form.predicate}
                  onChange={(e) => setForm((f) => ({ ...f, predicate: e.target.value }))}
                />
              </div>
              <div>
                <label className="field-label">Value</label>
                <input
                  className="field-input"
                  placeholder="e.g. v2"
                  value={form.value}
                  onChange={(e) => setForm((f) => ({ ...f, value: e.target.value }))}
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="editorial-section-title">Provenance &amp; Horizon</h2>
            <div>
              <label className="field-label">Source</label>
              <input
                className="field-input"
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="field-label">Source Reliability</label>
                <span className="font-mono-tabular text-[14.5px] font-semibold text-[#704553]">
                  {form.source_reliability}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={form.source_reliability}
                onChange={(e) =>
                  setForm((f) => ({ ...f, source_reliability: Number(e.target.value) }))
                }
                className="w-full accent-[#704553]"
              />
            </div>
            <div>
              <label className="field-label">Revalidation Interval (days)</label>
              <input
                type="number"
                min={1}
                max={3650}
                className="field-input"
                value={form.revalidation_interval_days}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    revalidation_interval_days: Number(e.target.value) || 30,
                  }))
                }
              />
            </div>
            <label className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] px-4 py-3 text-[15px] font-medium">
              <input
                type="checkbox"
                checked={form.verified}
                onChange={(e) => setForm((f) => ({ ...f, verified: e.target.checked }))}
                className="h-4 w-4 accent-[#704553]"
              />
              <span>Mark as initially verified upon ingestion</span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-3">
              <Link href="/vault" className="btn">
                Cancel
              </Link>
              <button type="submit" disabled={submitting} className="btn btn-primary">
                {submitting ? "Ingesting & Syncing…" : "Create Memory"}
              </button>
            </div>
          </div>
        </div>

        {created && (
          <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-[#adc3a6] bg-[#edf4eb] p-5 text-[15.5px] text-[#365030]">
            <div>
              <div className="text-[18px] font-semibold">Memory created and evaluated</div>
              <div className="font-mono-tabular mt-1 text-[13.5px]">
                ID: {created.id} · Status: {created.status} · Hindsight sync: {created.sync_status}
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => router.push(`/vault?memory=${encodeURIComponent(created.id)}`)}
                className="btn btn-sm"
              >
                Inspect in Vault
              </button>
              <Link href="/evidence" className="btn btn-primary btn-sm">
                Continue to Step 2: Add Evidence <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
