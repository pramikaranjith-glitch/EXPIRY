"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, HelpCircle, Search, ShieldX } from "lucide-react";
import { expiryApi } from "../lib/api";
import type { RecallResponse } from "../lib/types";
import {
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  formatShortDate,
} from "../components/ui";

const SAMPLE_QUERIES = [
  "Payment API",
  "Scholarship deadline",
  "Store opening hours",
  "Payment SDK checkout",
];

export function TrustPage() {
  const [query, setQuery] = useState("Payment API");
  const [result, setResult] = useState<RecallResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function runQuery(qText?: string) {
    const activeQuery = (qText ?? query).trim();
    if (!activeQuery) return;
    setLoading(true);
    setError("");
    try {
      const res = await expiryApi.recall(activeQuery, 20);
      setResult(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Trusted recall failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Trusted Knowledge Retrieval"
        title="Trust Query"
        subtitle="Ask a question and receive reconciled answers with provenance, validity scores, and explicit exclusions."
        artworkSrc="/visuals/trust-recall-prism.png"
        artworkAlt="Epistemic crystal prism filtering coherent knowledge strands"
      />

      <ErrorBanner message={error} />

      {/* Prominent Query Composer */}
      <section className="surface-card p-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runQuery();
          }}
          className="flex flex-col gap-2.5 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8b8085]"
            />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Which Payment API version should I use for checkout?"
              className="field-input !h-10 !pl-10 text-[13.5px]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="btn btn-primary !h-10 px-6"
          >
            <Search size={14} />
            {loading ? "Querying…" : "Ask"}
          </button>
        </form>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#8b8085]">Examples:</span>
          {SAMPLE_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                runQuery(sample);
              }}
              className="rounded-full border border-[#ddd3cf] bg-[#faf7f4] px-3 py-0.5 text-[11.5px] text-[#62575e] hover:bg-[#eee6df]"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {result && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.3fr_0.9fr]">
          {/* Left: Trusted Answer + Excluded from Answer */}
          <div className="space-y-4">
            <section className="surface-card overflow-hidden">
              <SectionHead
                title="Trusted Answer"
                subtitle={`${result.trusted_memories.length} authoritative match${
                  result.trusted_memories.length === 1 ? "" : "es"
                }`}
                right={<CheckCircle2 size={16} className="text-[#627e58]" />}
              />
              <div className="divide-y divide-[#ddd3cf]">
                {result.trusted_memories.length === 0 ? (
                  <div className="p-8 text-center">
                    <div className="text-[13.5px] font-semibold text-[#292229]">
                      {result.status === "insufficient_trusted_knowledge"
                        ? "Insufficient Trusted Knowledge"
                        : "No trusted records returned"}
                    </div>
                    <p className="mt-1 text-[12px] text-[#8b8085]">
                      EXPIRY refused to surface outdated, superseded, or unanchored claims.
                    </p>
                  </div>
                ) : (
                  result.trusted_memories.map((item, idx) => (
                    <div key={`${item.memory_id}-${idx}`} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <StatusPill value={item.status} />
                          {item.preferred_replacement && (
                            <span className="rounded-full border border-[#dacbd9] bg-[#f5eff5] px-2.5 py-0.5 text-[10.5px] font-medium text-[#704553]">
                              Preferred Replacement
                            </span>
                          )}
                        </div>
                        {item.validity_score !== undefined && (
                          <span className="font-mono-tabular text-[12px] font-semibold text-[#4c6744]">
                            Validity {item.validity_score}%
                          </span>
                        )}
                      </div>

                      {item.title && (
                        <div className="font-serif-editorial mt-2 text-[20px] font-medium text-[#292229]">
                          {item.title}
                        </div>
                      )}
                      <p className="mt-1 text-[13.5px] leading-relaxed text-[#292229]">
                        {item.text}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#ddd3cf] pt-2.5 text-[11px] text-[#8b8085]">
                        <span>
                          Source: {item.source || "PostgreSQL"}
                          {item.source_reliability !== undefined
                            ? ` (${item.source_reliability}% rel)`
                            : ""}
                          {item.last_verified_at
                            ? ` · Verified ${formatShortDate(item.last_verified_at)}`
                            : ""}
                        </span>
                        <Link
                          href={`/vault?memory=${encodeURIComponent(item.memory_id)}`}
                          className="inline-flex items-center gap-1 font-medium text-[#704553] hover:underline"
                        >
                          View details <ArrowRight size={11} />
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <section className="surface-card overflow-hidden">
              <SectionHead
                title={`Excluded from Answer (${
                  result.excluded_memories.length + result.unmatched_memories.length
                })`}
                subtitle="Superseded, expired, or unmatched Hindsight candidates blocked"
                right={<ShieldX size={16} className="text-[#a64f52]" />}
              />
              <div className="divide-y divide-[#ddd3cf]">
                {result.excluded_memories.length === 0 && result.unmatched_memories.length === 0 ? (
                  <div className="p-6 text-center text-[12px] text-[#8b8085]">
                    No outdated or unmatched memories were excluded on this query.
                  </div>
                ) : (
                  <>
                    {result.excluded_memories.map((item, idx) => (
                      <div key={`${item.memory_id}-${idx}`} className="bg-[#faecec]/55 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12.5px] font-medium text-[#292229]">
                            {item.title || item.text}
                          </span>
                          <StatusPill value={item.status} />
                        </div>
                        <div className="mt-1 text-[11.5px] text-[#8b3f42]">
                          Excluded: {item.reason}
                        </div>
                      </div>
                    ))}
                    {result.unmatched_memories.map((item, idx) => (
                      <div key={`unmatched-${idx}`} className="p-3.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#8b8085]">
                          <HelpCircle size={12} />
                          Unmatched Hindsight Fragment
                        </div>
                        <p className="mt-1 text-[12px] text-[#62575e]">{item.text}</p>
                        <div className="mt-0.5 text-[11px] text-[#8b8085]">{item.reason}</div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </section>
          </div>

          {/* Right: Epistemic Verification Checklist */}
          <aside className="surface-card h-fit p-5">
            <div className="text-[12px] font-semibold text-[#292229]">Why this answer?</div>
            <p className="mt-1 text-[12px] text-[#8b8085]">
              Hindsight semantic recall is reconciled step-by-step against authoritative PostgreSQL
              status.
            </p>
            <ul className="mt-4 space-y-2.5 text-[12.5px] text-[#292229]">
              <li className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#627e58]" />
                <span>
                  Hindsight recalled{" "}
                  <strong>
                    {result.trusted_memories.length +
                      result.excluded_memories.length +
                      result.unmatched_memories.length}
                  </strong>{" "}
                  semantic candidates.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#627e58]" />
                <span>
                  <strong>{result.excluded_memories.length}</strong> superseded or expired claims were
                  filtered out by PostgreSQL authority.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-[#627e58]" />
                <span>
                  <strong>{result.trusted_memories.length}</strong> verified authoritative{" "}
                  {result.trusted_memories.length === 1 ? "memory" : "memories"} surfaced with
                  provenance.
                </span>
              </li>
            </ul>
          </aside>
        </div>
      )}
    </div>
  );
}
