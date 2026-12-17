"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  FileSearch,
  HelpCircle,
  Search,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type { RecallResponse } from "../lib/types";
import {
  DisclosureSection,
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  formatMemoryTitle,
  formatShortDate,
} from "../components/ui";

const SAMPLE_QUERIES = [
  "Which Payment API version should I use for checkout?",
  "Payment API",
  "Scholarship deadline",
  "Store opening hours",
  "Payment SDK checkout",
];

export function TrustPage() {
  const [query, setQuery] = useState("Which Payment API version should I use for checkout?");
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
      try {
        if (typeof window !== "undefined") {
          window.localStorage.setItem("expiry_trust_query_verified", new Date().toISOString());
        }
      } catch {
        // ignore storage restrictions
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Trusted recall failed.");
    } finally {
      setLoading(false);
    }
  }

  const excludedTotal =
    (result?.excluded_memories.length ?? 0) + (result?.unmatched_memories.length ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Epistemic Filtering & Grounded Recall"
        title="Trust Query"
        subtitle="Ask any question in plain English. EXPIRY retrieves semantic matches from Hindsight, reconciles them with authoritative PostgreSQL validity, and blocks outdated or superseded answers."
        artworkSrc="/visuals/trust-recall-prism.png"
        artworkAlt="Organic biological membrane veil filtering out pale stale strands and passing clarified plum and sage fibers"
        tutorial={{
          title: "How Trust Query Works",
          whatItDoes:
            "Combines Hindsight semantic search with authoritative PostgreSQL lifecycle states so only current, trustworthy knowledge is returned.",
          whyItMatters:
            "Standard RAG pipelines often surface deprecated APIs or stale documentation just because the keywords match.",
          howToUse: [
            "Type a natural-language question or click one of the sample questions below.",
            "Click 'Ask Trusted Memory' to run Hindsight recall plus PostgreSQL filtering.",
            "Review the Trusted Answer, inspect supporting provenance, or expand Excluded Evidence.",
          ],
          whatHappensNext:
            "Superseded and expired claims stay cleanly separated under Excluded Evidence with explicit reasons.",
          nextStepLabel: "Explore Full Payment API Story",
          nextStepHref: "/demo",
        }}
      />

      <ErrorBanner message={error} />

      {/* Prominent Natural-Language Question Composer */}
      <section className="interactive-card p-6">
        <label htmlFor="trust-query-input" className="field-label text-[16px]">
          Ask EXPIRY a question
        </label>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runQuery();
          }}
          className="mt-2 flex flex-col gap-3 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search
              size={20}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#685c63]"
            />
            <input
              id="trust-query-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Which Payment API version should I use for checkout?"
              className="field-input !h-[54px] !pl-12 !text-[17px]"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="btn btn-primary !h-[54px] px-7"
          >
            <ShieldCheck size={18} />
            {loading ? "Querying…" : "Ask Trusted Memory"}
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-medium text-[#685c63]">Try an example:</span>
          {SAMPLE_QUERIES.map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => {
                setQuery(sample);
                runQuery(sample);
              }}
              className="min-h-[38px] rounded-full border-2 border-[#d4c6bf] bg-[#faf7f4] px-4 py-1 text-[14px] font-medium text-[#534750] hover:border-[#704553]"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {result && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.35fr_0.95fr]">
            {/* Left: Plain-English Trusted Results */}
            <section className="surface-card overflow-hidden">
              <SectionHead
                title="Trusted Answer"
                subtitle={`${result.trusted_memories.length} verified authoritative match${
                  result.trusted_memories.length === 1 ? "" : "es"
                }`}
                right={<CheckCircle2 size={20} className="text-[#4d6b45]" />}
              />
              <div className="divide-y divide-[#d4c6bf]">
                {result.trusted_memories.length === 0 ? (
                  <div className="p-8 text-center">
                    <div className="text-[18px] font-semibold text-[#261e25]">
                      {result.status === "insufficient_trusted_knowledge"
                        ? "Insufficient Trusted Knowledge"
                        : "No trusted records returned"}
                    </div>
                    <p className="mt-2 text-[15.5px] text-[#685c63]">
                      EXPIRY refused to surface outdated, superseded, or unanchored claims. Expand{" "}
                      <strong>Inspect Supporting &amp; Excluded Evidence</strong> below to see what
                      was blocked.
                    </p>
                  </div>
                ) : (
                  result.trusted_memories.map((item, idx) => (
                    <div key={`${item.memory_id}-${idx}`} className="p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusPill value={item.status} />
                          {item.preferred_replacement && (
                            <span className="rounded-full border border-[#cbb3cb] bg-[#f3ebf4] px-3 py-0.5 text-[13px] font-semibold text-[#704553]">
                              Preferred Active Replacement
                            </span>
                          )}
                        </div>
                        {item.validity_score !== undefined && (
                          <span className="font-mono-tabular text-[15px] font-semibold text-[#4d6b45]">
                            Validity {item.validity_score}%
                          </span>
                        )}
                      </div>

                      {item.title && (
                        <h3 className="font-serif-editorial mt-3 text-[25px] leading-snug text-[#261e25]">
                          {formatMemoryTitle(item.title)}
                        </h3>
                      )}
                      <p className="mt-2 text-[16.5px] leading-relaxed text-[#261e25]">
                        {item.text}
                      </p>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#d4c6bf] pt-3.5 text-[14px] text-[#685c63]">
                        <span>
                          Source: {item.source || "PostgreSQL"}
                          {item.source_reliability !== undefined
                            ? ` (${item.source_reliability}% reliability)`
                            : ""}
                          {item.last_verified_at
                            ? ` · Verified ${formatShortDate(item.last_verified_at)}`
                            : ""}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <Link
                            href={`/vault?memory=${encodeURIComponent(item.memory_id)}`}
                            className="btn btn-sm"
                          >
                            <FileSearch size={15} />
                            Inspect Supporting Evidence
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Right: Plain-English Epistemic Explanation */}
            <aside className="surface-card h-fit p-6">
              <h2 className="editorial-section-title">Why This Answer Is Trusted</h2>
              <p className="mt-2 text-[15.5px] leading-relaxed text-[#534750]">
                Hindsight semantic recall was reconciled step-by-step against authoritative
                PostgreSQL lifecycle status.
              </p>
              <ul className="mt-5 space-y-3.5 text-[15.5px] text-[#261e25]">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 size={19} className="mt-0.5 shrink-0 text-[#4d6b45]" />
                  <span>
                    Recalled{" "}
                    <strong>
                      {result.trusted_memories.length +
                        result.excluded_memories.length +
                        result.unmatched_memories.length}
                    </strong>{" "}
                    candidate memories relevant to your question.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldX size={19} className="mt-0.5 shrink-0 text-[#923c40]" />
                  <span>
                    Blocked <strong>{result.excluded_memories.length}</strong> superseded or expired
                    claim(s) from polluting the answer.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 size={19} className="mt-0.5 shrink-0 text-[#4d6b45]" />
                  <span>
                    Surfaced <strong>{result.trusted_memories.length}</strong> active verified
                    record(s) with full provenance.
                  </span>
                </li>
              </ul>

              <div className="mt-6 border-t border-[#d4c6bf] pt-4">
                <Link href="/evidence" className="btn btn-sm w-full">
                  Challenge a Claim in Evidence Centre <ArrowRight size={15} />
                </Link>
              </div>
            </aside>
          </div>

          {/* Progressive Disclosure: Excluded & Unmatched Hindsight Candidates */}
          <DisclosureSection
            title="Inspect Supporting & Excluded Evidence"
            subtitle="See exactly which outdated, superseded, or unmatched Hindsight candidates were blocked."
            badge={`${excludedTotal} blocked`}
            icon={<ShieldX size={20} />}
          >
            {excludedTotal === 0 ? (
              <div className="p-6 text-center text-[15.5px] text-[#685c63]">
                No outdated or unmatched memories were excluded on this query.
              </div>
            ) : (
              <div className="space-y-3">
                {result.excluded_memories.map((item, idx) => (
                  <div
                    key={`${item.memory_id}-${idx}`}
                    className="rounded-xl border-2 border-[#dcabae] bg-[#fae9ea]/55 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[16px] font-semibold text-[#261e25]">
                        {formatMemoryTitle(item.title) || item.text}
                      </span>
                      <StatusPill value={item.status} />
                    </div>
                    <div className="mt-1.5 text-[14.5px] font-medium text-[#7d3638]">
                      Excluded reason: {item.reason}
                    </div>
                  </div>
                ))}
                {result.unmatched_memories.map((item, idx) => (
                  <div
                    key={`unmatched-${idx}`}
                    className="rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4"
                  >
                    <div className="flex items-center gap-2 text-[14px] font-semibold text-[#685c63]">
                      <HelpCircle size={16} />
                      Unmatched Hindsight Fragment
                    </div>
                    <p className="mt-1.5 text-[15px] text-[#534750]">{item.text}</p>
                    <div className="mt-1 text-[13.5px] text-[#685c63]">{item.reason}</div>
                  </div>
                ))}
              </div>
            )}
          </DisclosureSection>
        </div>
      )}
    </div>
  );
}
