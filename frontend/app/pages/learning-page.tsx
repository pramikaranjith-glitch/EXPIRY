"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  FlaskConical,
  RefreshCw,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  LearningProfileRecord,
  LearningRecalculateResponse,
  ValidationEventRecord,
} from "../lib/types";
import {
  DisclosureSection,
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  formatDateTime,
} from "../components/ui";

const DEFAULT_CATEGORIES = [
  "software apis",
  "education",
  "personal",
  "general",
  "finance",
  "healthcare",
];

export function LearningPage() {
  const [profiles, setProfiles] = useState<LearningProfileRecord[]>([]);
  const [history, setHistory] = useState<ValidationEventRecord[]>([]);
  const [category, setCategory] = useState("software apis");
  const [result, setResult] = useState<LearningRecalculateResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [profRes, histRes] = await Promise.all([
        expiryApi.learningProfiles(),
        expiryApi.learningHistory(),
      ]);
      setProfiles(profRes.items || []);
      setHistory(histRes.items || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load learning telemetry.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([expiryApi.learningProfiles(), expiryApi.learningHistory()])
      .then(([profRes, histRes]) => {
        if (!active) return;
        setProfiles(profRes.items || []);
        setHistory(histRes.items || []);
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : "Failed to load learning telemetry.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleRecalculate() {
    if (!category.trim()) return;
    setRecalculating(true);
    setError("");
    try {
      const res = await expiryApi.recalculateLearning(category.trim());
      setResult(res);
      await loadData();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Policy recalculation failed.");
    } finally {
      setRecalculating(false);
    }
  }

  const activeProfile = profiles.find((p) => p.category.toLowerCase() === category.toLowerCase());
  const beforeDays = result?.previous_verification_interval ?? activeProfile?.previous_interval ?? 30;
  const afterDays =
    result?.new_verification_interval ?? activeProfile?.current_recommended_interval ?? 30;
  const pctDelta = beforeDays > 0 ? Math.round(((afterDays - beforeDays) / beforeDays) * 100) : 0;

  const plainEnglishSummary =
    afterDays < beforeDays
      ? `Because recent outcomes in "${category}" surfaced surprises or contradictions, EXPIRY shortened the revalidation cadence from ${beforeDays} days to ${afterDays} days so claims are checked sooner.`
      : afterDays > beforeDays
      ? `Because "${category}" claims have remained consistently accurate, EXPIRY relaxed checks from ${beforeDays} days to ${afterDays} days.`
      : `Verification cadence for "${category}" is currently set to every ${afterDays} days. Recalculate after new validations or contradictions to adapt based on Hindsight experiences.`;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Adaptive Experience Memory"
        title="Learning Lab"
        subtitle="See what EXPIRY has learned from past verification successes and failures—and how Hindsight adjusts how often similar claims should be re-checked."
        artworkSrc="/visuals/learning-plasticity-cortex.png"
        artworkAlt="Organic remodeling neural filaments adapting pathways"
        actions={
          <>
            <button
              type="button"
              onClick={handleRecalculate}
              disabled={recalculating}
              className="btn btn-primary"
            >
              <BrainCircuit size={18} />
              {recalculating ? "Recalling Hindsight…" : "Recalculate Policy"}
            </button>
            <Link href="/demo" className="btn">
              <FlaskConical size={18} className="text-[#704553]" />
              Generate Demo Experience
            </Link>
          </>
        }
        tutorial={{
          title: "How Learning Lab Works",
          whatItDoes:
            "Queries Hindsight for past validation & contradiction outcomes per category and updates revalidation intervals automatically.",
          whyItMatters:
            "Volatile categories (like fast-changing APIs) get checked more frequently, while stable knowledge avoids noisy alerts.",
          howToUse: [
            "Pick a knowledge category below (such as 'software apis').",
            "Click 'Recalculate Policy' to ask Hindsight for relevant past validation experiences.",
            "Review the plain-English before-and-after change and recalled experience excerpts.",
          ],
          whatHappensNext:
            "New and existing memories in that category inherit the calibrated verification interval.",
          nextStepLabel: "Continue to Time Simulator",
          nextStepHref: "/simulator",
        }}
      />

      <ErrorBanner message={error} />

      {/* Category Picker + Plain-English Insight Card */}
      <section className="interactive-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="eyebrow-label">Select Knowledge Category</span>
            <h2 className="editorial-section-title mt-1 capitalize">{category}</h2>
          </div>
          {result && (
            <StatusPill
              value={result.hindsight_status === "succeeded" ? "succeeded" : "failed"}
            />
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <input
            aria-label="Category to recalculate"
            className="field-input !w-56"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
          {DEFAULT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`filter-pill !rounded-full capitalize ${
                category.toLowerCase() === cat ? "active" : ""
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Before -> After Plain-English Card */}
        <div className="mt-6 grid grid-cols-1 items-center gap-5 rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] p-6 md:grid-cols-[1fr_auto_1fr]">
          <div>
            <div className="text-[13.5px] font-semibold uppercase tracking-[0.09em] text-[#685c63]">
              Previous Check Cadence
            </div>
            <div className="font-mono-tabular mt-1.5 text-[36px] font-semibold text-[#261e25]">
              {beforeDays} <span className="text-[18px] font-normal">days</span>
            </div>
          </div>

          <div className="flex flex-col items-center">
            <ArrowRight size={26} className="text-[#704553]" />
            {pctDelta !== 0 && (
              <span
                className={`font-mono-tabular mt-2 rounded-full px-3 py-1 text-[13px] font-semibold ${
                  pctDelta < 0
                    ? "bg-[#fbf2e2] text-[#8f6728]"
                    : "bg-[#edf4eb] text-[#4d6b45]"
                }`}
              >
                {pctDelta > 0 ? `+${pctDelta}%` : `${pctDelta}%`}
              </span>
            )}
          </div>

          <div className="md:text-right">
            <div className="text-[13.5px] font-semibold uppercase tracking-[0.09em] text-[#704553]">
              {result?.influenced_by_hindsight ? "Adapted by Hindsight" : "Recommended Cadence"}
            </div>
            <div className="font-mono-tabular mt-1.5 text-[36px] font-semibold text-[#704553]">
              {afterDays} <span className="text-[18px] font-normal">days</span>
            </div>
          </div>
        </div>

        {/* Plain-English Explanation + Recommended Next Action */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div className="rounded-xl border border-[#d4c6bf] bg-[#fffcfa] p-5">
            <div className="text-[13.5px] font-semibold uppercase tracking-[0.09em] text-[#704553]">
              What EXPIRY Learned
            </div>
            <p className="mt-2 text-[16.5px] leading-relaxed text-[#261e25]">
              {result?.learning_rationale ||
                activeProfile?.learning_explanation ||
                plainEnglishSummary}
            </p>
            <p className="mt-2 text-[15px] text-[#685c63]">{plainEnglishSummary}</p>
          </div>

          <div className="flex flex-col justify-between rounded-xl border border-[#d4c6bf] bg-[#fffcfa] p-5">
            <div>
              <div className="text-[13.5px] font-semibold uppercase tracking-[0.09em] text-[#704553]">
                Recommended Next Actions
              </div>
              <ul className="mt-2 space-y-2 text-[15.5px] text-[#534750]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={17} className="mt-1 shrink-0 text-[#4d6b45]" />
                  <span>Preview how this cadence changes future risk in Time Simulator.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 size={17} className="mt-1 shrink-0 text-[#4d6b45]" />
                  <span>Submit fresh evidence if any record in this category changed.</span>
                </li>
              </ul>
            </div>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <Link href="/simulator" className="btn btn-primary btn-sm">
                Open Time Simulator <ArrowRight size={15} />
              </Link>
              <Link href="/vault" className="btn btn-sm">
                Review Vault Claims
              </Link>
            </div>
          </div>
        </div>

        {/* Actual Recalled Excerpts */}
        {result && (
          <div className="mt-5">
            <div className="mb-2.5 text-[13.5px] font-semibold uppercase tracking-[0.1em] text-[#685c63]">
              Recalled Hindsight Experiences ({result.supporting_experience_excerpts.length})
            </div>
            {result.supporting_experience_excerpts.length === 0 ? (
              <div className="rounded-xl border border-[#d4c6bf] bg-[#faf7f4] p-4 text-[15px] text-[#685c63]">
                No relevant Hindsight excerpts matched this category; existing policy preserved.
              </div>
            ) : (
              <div className="space-y-2.5">
                {result.supporting_experience_excerpts.map((excerpt, i) => (
                  <blockquote
                    key={i}
                    className="m-0 rounded-r-xl border-l-4 border-[#745171] bg-[#faf7f4] px-4 py-3 text-[15.5px] leading-relaxed text-[#534750]"
                  >
                    {excerpt}
                  </blockquote>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Progressive Disclosure: Detailed Learning Analysis */}
      <DisclosureSection
        title="Detailed Learning Analysis"
        subtitle="Inspect category calibration intervals, pass/fail validation counts, and chronological learning events."
        badge={`${profiles.length} categories · ${history.length} events`}
        icon={<BarChart3 size={20} />}
      >
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <section className="surface-card overflow-hidden">
            <SectionHead
              title="Category Policy Profiles"
              subtitle={loading ? "Loading…" : `${profiles.length} calibrated categories`}
              right={
                <button type="button" onClick={loadData} className="btn btn-sm">
                  <RefreshCw size={14} /> Refresh
                </button>
              }
            />
            <div className="divide-y divide-[#d4c6bf]">
              {profiles.length === 0 ? (
                <div className="p-8 text-center text-[15px] text-[#685c63]">
                  No category profiles stored yet. Click Recalculate Policy above or run Demo Studio.
                </div>
              ) : (
                profiles.map((p) => {
                  const delta = p.current_recommended_interval - p.previous_interval;
                  return (
                    <button
                      key={p.category}
                      type="button"
                      onClick={() => setCategory(p.category)}
                      className={`flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-[#faf7f4] ${
                        category.toLowerCase() === p.category ? "bg-[#f5ede7]" : ""
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <div className="text-[16px] font-semibold capitalize text-[#261e25]">
                          {p.category}
                        </div>
                        <div className="font-mono-tabular mt-0.5 text-[13.5px] text-[#685c63]">
                          Interval: {p.previous_interval}d → {p.current_recommended_interval}d ·{" "}
                          {p.successful_validations} pass / {p.failed_validations} fail
                        </div>
                      </div>
                      <span
                        className={`font-mono-tabular rounded-full px-3 py-1 text-[13.5px] font-semibold ${
                          delta < 0
                            ? "bg-[#fbf2e2] text-[#8f6728]"
                            : delta > 0
                            ? "bg-[#edf4eb] text-[#4d6b45]"
                            : "bg-[#f1edef] text-[#5e575f]"
                        }`}
                      >
                        {p.current_recommended_interval}d
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <section className="surface-card overflow-hidden">
            <SectionHead
              title={`Validation & Learning Events (${history.length})`}
              subtitle="Auditable chronological history"
            />
            <div className="max-h-80 divide-y divide-[#d4c6bf] overflow-y-auto">
              {history.length === 0 ? (
                <div className="p-8 text-center text-[15px] text-[#685c63]">
                  No validation events recorded yet.
                </div>
              ) : (
                history.map((evt) => (
                  <div key={evt.id} className="px-5 py-3.5 text-[15px]">
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill value={evt.validation_outcome} />
                      <span className="font-mono-tabular text-[13px] text-[#685c63]">
                        {formatDateTime(evt.timestamp)}
                      </span>
                    </div>
                    <div className="mt-1.5 text-[#534750]">
                      <span className="font-mono-tabular text-[13.5px] text-[#685c63]">
                        {evt.previous_status || "—"} → {evt.resulting_status}:{" "}
                      </span>
                      {evt.reason || "Validation event"}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </DisclosureSection>
    </div>
  );
}
