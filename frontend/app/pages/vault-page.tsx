"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Edit3,
  History,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type { EvidenceRecord, MemoryDetail, MemoryRecord, ValidationEventRecord } from "../lib/types";
import { CollaborationPanel } from "../components/collaboration-panel";
import {
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  SuccessBanner,
  formatDateTime,
  formatShortDate,
} from "../components/ui";

const STATUS_TABS = ["all", "valid", "at_risk", "expired", "superseded", "unverified"] as const;

export function VaultPage() {
  const searchParams = useSearchParams();
  const initialMemoryId = searchParams.get("memory");

  const [items, setItems] = useState<MemoryRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(initialMemoryId);
  const [detail, setDetail] = useState<MemoryDetail | null>(null);
  const [evidenceHistory, setEvidenceHistory] = useState<EvidenceRecord[]>([]);
  const [validationHistory, setValidationHistory] = useState<ValidationEventRecord[]>([]);

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "",
    content: "",
    category: "",
    subject: "",
    predicate: "",
    value: "",
    source: "",
    source_reliability: 50,
    revalidation_interval_days: 30,
  });

  const [loading, setLoading] = useState(true);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  const loadMemories = useCallback(async () => {
    setError("");
    try {
      const res = await expiryApi.memories(200);
      const list = res.items || [];
      setItems(list);
      setSelectedId((prev) => (prev && list.some((m) => m.id === prev) ? prev : list[0]?.id || null));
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

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Authoritative Repository"
        title="Memory Vault"
        subtitle="Inspect validity, provenance, version genealogy, and Hindsight synchronization across all stored knowledge."
        artworkSrc="/visuals/vault-archival-layers.png"
        artworkAlt="Layered archival memory strata sculpture"
        actions={
          <Link href="/add-memory" className="btn btn-primary">
            <Plus size={14} />
            Add Memory
          </Link>
        }
      />

      <ErrorBanner message={error} />
      <SuccessBanner message={feedback} />

      {/* Horizontal Filter Pill Strip & Search */}
      <section className="surface-card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_TABS.filter((s) => s === "all" || (statusCounts[s] || 0) > 0 || ["valid", "at_risk", "expired", "superseded"].includes(s)).map(
            (s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`rounded-md px-3 py-1.5 text-[13.5px] font-medium capitalize transition ${
                  statusFilter === s
                    ? "bg-[#704553] text-white"
                    : "border border-[#ddd3cf] bg-[#faf7f4] text-[#584e55] hover:bg-[#eee6df]"
                }`}
              >
                {s.replace(/_/g, " ")} ({statusCounts[s] || 0})
              </button>
            )
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="field-select !w-auto text-[14px] capitalize"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <div className="relative w-60">
            <Search
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6f646b]"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search memories…"
              className="field-input !pl-9 text-[14px]"
            />
          </div>
        </div>
      </section>

      {/* 2-Column Split: Archival List + Detailed Inspector */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_410px]">
        <section className="surface-card overflow-hidden">
          <SectionHead
            title={`Memories (${filtered.length})`}
            subtitle={loading ? "Loading archive…" : "Stored validity and verification schedule"}
            right={
              <button type="button" onClick={loadMemories} className="btn btn-sm">
                <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
                Refresh
              </button>
            }
          />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#ddd3cf] bg-[#faf7f4] text-[12px] font-semibold uppercase tracking-[0.09em] text-[#6f646b]">
                  <th className="px-4 py-3">Claim</th>
                  <th className="px-3 py-3">Status</th>
                  <th className="px-3 py-3">Stored Validity</th>
                  <th className="px-3 py-3">Next Check</th>
                  <th className="px-3 py-3">Sync</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ddd3cf] text-[14.5px]">
                {filtered.map((m) => {
                  const isSelected = selectedId === m.id;
                  return (
                    <tr
                      key={m.id}
                      onClick={() => setSelectedId(m.id)}
                      className={`cursor-pointer transition ${
                        isSelected ? "bg-[#f5ede7]" : "hover:bg-[#faf7f4]"
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-[#292229]">{m.title}</div>
                        <div className="mt-0.5 text-[12.5px] capitalize text-[#6f646b]">
                          {m.category} · v{m.version}
                          {m.value ? ` · ${m.value}` : ""}
                        </div>
                      </td>
                      <td className="px-3 py-3.5">
                        <StatusPill value={m.status} />
                      </td>
                      <td className="px-3 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div className="h-2 w-16 overflow-hidden rounded-full bg-[#eee6df]">
                            <div
                              className="h-full rounded-full bg-[#704553]"
                              style={{
                                width: `${Math.min(100, Math.max(0, m.validity_score || 0))}%`,
                              }}
                            />
                          </div>
                          <span className="font-mono-tabular text-[13px] font-medium">
                            {m.validity_score ?? "—"}%
                          </span>
                        </div>
                      </td>
                      <td className="font-mono-tabular px-3 py-3.5 text-[13px] text-[#584e55]">
                        {formatShortDate(m.next_verification_at)}
                      </td>
                      <td className="px-3 py-3.5">
                        <StatusPill value={m.sync_status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {!loading && filtered.length === 0 && (
              <div className="p-10 text-center text-[12.5px] text-[#8b8085]">
                No memories match the active filter criteria.
              </div>
            )}
          </div>
        </section>

        {/* Detailed Archival Inspector */}
        <aside className="surface-card flex flex-col overflow-hidden">
          <SectionHead
            title="Record Inspector"
            subtitle={detail ? `ID ${detail.id.slice(0, 8)} · Version ${detail.version}` : "Select a memory"}
            right={
              detail && (
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="btn btn-sm"
                >
                  {editing ? <X size={13} /> : <Edit3 size={13} />}
                  {editing ? "Cancel" : "Edit"}
                </button>
              )
            }
          />

          {!detail ? (
            <div className="p-8 text-center text-[12.5px] text-[#8b8085]">
              Select a memory from the archive to inspect calculated validity, provenance, and
              version genealogy.
            </div>
          ) : editing ? (
            <form onSubmit={handleSaveEdit} className="space-y-3 p-4">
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
                  className="field-textarea !min-h-[80px]"
                  value={editForm.content}
                  onChange={(e) => setEditForm((f) => ({ ...f, content: e.target.value }))}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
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
                <Save size={14} />
                {actionBusy === "save" ? "Saving…" : "Save Changes"}
              </button>
            </form>
          ) : (
            <div className="space-y-4 p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusPill value={detail.status} />
                  <StatusPill value={detail.sync_status} />
                </div>
                <h2 className="font-serif-editorial mt-2 text-[22px] font-medium leading-snug text-[#292229]">
                  {detail.title}
                </h2>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#62575e]">
                  {detail.content}
                </p>
              </div>

              {/* Distinctly Labeled Metrics (no contradiction!) */}
              <div className="grid grid-cols-3 gap-2 rounded-lg border border-[#ddd3cf] bg-[#faf7f4] p-3">
                <div>
                  <div className="text-[10px] text-[#8b8085]">Stored Validity</div>
                  <div className="font-mono-tabular mt-0.5 text-[16px] font-semibold text-[#292229]">
                    {detail.validity_score}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8b8085]">Calculated Live</div>
                  <div className="font-mono-tabular mt-0.5 text-[16px] font-semibold text-[#704553]">
                    {detail.expiry?.validity_score ?? detail.validity_score}%
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#8b8085]">Next Check</div>
                  <div className="font-mono-tabular mt-1 text-[11px] font-medium text-[#292229]">
                    {formatShortDate(detail.next_verification_at)}
                  </div>
                </div>
              </div>

              {/* Provenance */}
              <div className="rounded-lg border border-[#ddd3cf] bg-[#fffcfa] p-3 text-[11.5px]">
                <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                  Provenance &amp; Triple
                </div>
                <div className="mt-1.5 font-medium text-[#292229]">
                  {detail.source || "Unspecified source"} · {detail.source_reliability}% reliability
                </div>
                {(detail.subject || detail.predicate || detail.value) && (
                  <div className="font-mono-tabular mt-1 text-[11px] text-[#62575e]">
                    {[detail.subject, detail.predicate, detail.value].filter(Boolean).join(" → ")}
                  </div>
                )}
              </div>

              {/* Visual Connected Version Genealogy */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                  <History size={12} />
                  Version Lineage ({versionChain.length})
                </div>
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#ddd3cf] bg-[#faf7f4] p-3">
                  {versionChain.map((ver, idx) => {
                    const isCurrent = ver.id === detail.id;
                    return (
                      <React.Fragment key={ver.id}>
                        {idx > 0 && <span className="h-[1.5px] w-4 bg-[#ad8793]" />}
                        <button
                          type="button"
                          onClick={() => setSelectedId(ver.id)}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                            isCurrent
                              ? "border-[#704553] bg-[#fffcfa] font-semibold text-[#704553]"
                              : "border-[#ddd3cf] bg-white text-[#62575e] hover:bg-[#eee6df]"
                          }`}
                        >
                          <span className="font-mono-tabular">v{ver.version}</span>
                          {ver.value && <span>({ver.value})</span>}
                        </button>
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Verification History */}
              {(evidenceHistory.length > 0 || validationHistory.length > 0) && (
                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                    Verification History
                  </div>
                  {evidenceHistory.slice(0, 2).map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded border border-[#ddd3cf] bg-[#faf7f4] px-2.5 py-2 text-[11px]"
                    >
                      <div className="flex items-center justify-between">
                        <StatusPill value={ev.contradiction_assessment} />
                        <span className="font-mono-tabular text-[10px] text-[#8b8085]">
                          {ev.reliability}%
                        </span>
                      </div>
                      <div className="mt-1 text-[#62575e]">{ev.content}</div>
                    </div>
                  ))}
                  {validationHistory.slice(0, 2).map((evt) => (
                    <div
                      key={evt.id}
                      className="flex items-center justify-between rounded border border-[#ddd3cf] px-2.5 py-1.5 text-[11px]"
                    >
                      <StatusPill value={evt.validation_outcome} />
                      <span className="font-mono-tabular text-[10px] text-[#8b8085]">
                        {formatDateTime(evt.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Actions */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  disabled={actionBusy !== null || detail.status === "superseded"}
                  onClick={() => handleValidate("success")}
                  className="btn btn-primary btn-sm"
                >
                  <CheckCircle2 size={13} />
                  {actionBusy === "validate-success" ? "Verifying…" : "Verify Valid"}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null || detail.status === "superseded"}
                  onClick={() => handleValidate("failure")}
                  className="btn btn-sm"
                >
                  <ShieldAlert size={13} className="text-[#b58a49]" />
                  {actionBusy === "validate-failure" ? "Flagging…" : "Flag At-Risk"}
                </button>
                <button
                  type="button"
                  disabled={actionBusy !== null}
                  onClick={handleSync}
                  className="btn btn-sm"
                >
                  <RefreshCw size={13} className={actionBusy === "sync" ? "animate-spin" : ""} />
                  {actionBusy === "sync" ? "Syncing…" : "Sync Hindsight"}
                </button>
                <Link
                  href={`/evidence`}
                  className="btn btn-sm"
                  title="Open Evidence Centre to run Band Tom & Jerry collaborative analysis"
                >
                  Band Review →
                </Link>
              </div>
            </div>
          )}
        </aside>
      </div>

      {detail && <CollaborationPanel memoryId={detail.id} memories={items} />}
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
    source: "",
    source_reliability: 80,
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
    <div className="space-y-4">
      <PageHeader
        eyebrow="Knowledge Ingestion"
        title="Add Memory"
        subtitle="Record a structured fact with source reliability and a revalidation horizon. Category intervals inherit learned Hindsight policies."
        artworkSrc="/visuals/vault-archival-layers.png"
        actions={
          <Link href="/vault" className="btn">
            Back to Vault
          </Link>
        }
      />

      <ErrorBanner message={error} />

      <form onSubmit={handleSubmit} className="surface-card mx-auto max-w-4xl p-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="space-y-3.5">
            <h2 className="font-serif-editorial text-[22px] font-medium text-[#292229]">
              Claim &amp; Content
            </h2>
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

          <div className="space-y-3.5 border-t border-[#ddd3cf] pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <h2 className="font-serif-editorial text-[22px] font-medium text-[#292229]">
              Provenance &amp; Temporal Policy
            </h2>
            <div>
              <label className="field-label">Source Reference</label>
              <input
                className="field-input"
                placeholder="e.g. RFC-2026, Vendor Release Notes"
                value={form.source}
                onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
              />
            </div>
            <div>
              <div className="flex items-center justify-between">
                <label className="field-label">Source Reliability</label>
                <span className="font-mono-tabular text-[12px] font-semibold text-[#704553]">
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
            <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#ddd3cf] bg-[#faf7f4] px-3.5 py-2.5 text-[12.5px]">
              <input
                type="checkbox"
                checked={form.verified}
                onChange={(e) => setForm((f) => ({ ...f, verified: e.target.checked }))}
                className="accent-[#704553]"
              />
              <span>Mark as initially verified upon ingestion</span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2">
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
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#c6d6c0] bg-[#eef4ec] p-4 text-[12.5px] text-[#3f5838]">
            <div>
              <div className="font-semibold">Memory created and evaluated</div>
              <div className="font-mono-tabular mt-0.5 text-[11px]">
                ID: {created.id} · Status: {created.status} · Hindsight sync: {created.sync_status}
              </div>
            </div>
            <button
              type="button"
              onClick={() => router.push(`/vault?memory=${encodeURIComponent(created.id)}`)}
              className="btn btn-primary btn-sm"
            >
              Inspect in Vault
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
