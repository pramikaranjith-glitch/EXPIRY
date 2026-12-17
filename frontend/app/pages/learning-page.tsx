"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BrainCircuit, FlaskConical, RefreshCw } from "lucide-react";
import { expiryApi } from "../lib/api";
import type {
  LearningProfileRecord,
  LearningRecalculateResponse,
  ValidationEventRecord,
} from "../lib/types";
import {
  ErrorBanner,
  PageHeader,
  SectionHead,
  StatusPill,
  formatDateTime,
} from "../components/ui";

const DEFAULT_CATEGORIES = ["software apis", "education", "personal", "general", "finance", "healthcare"];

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
  const afterDays = result?.new_verification_interval ?? activeProfile?.current_recommended_interval ?? 30;
  const pctDelta =
    beforeDays > 0 ? Math.round(((afterDays - beforeDays) / beforeDays) * 100) : 0;

  return (
    <div className="space-y-3">
      <PageHeader
        eyebrow="Adaptive Synaptic Plasticity"
        title="Learning Lab"
        subtitle="Recall validation experiences from Hindsight and adapt revalidation intervals for future accuracy."
        artworkSrc="/visuals/learning-plasticity-cortex.png"
        artworkAlt="Synaptic plasticity layers adapting verification spacing"
        actions={
          <div className="flex gap-2">
            <Link href="/demo" className="btn">
              <FlaskConical size={14} className="text-[#704553]" />
              Generate Demo Experience
            </Link>
            <button
              type="button"
              onClick={handleRecalculate}
              disabled={recalculating}
              className="btn btn-primary"
            >
              <BrainCircuit size={14} />
              {recalculating ? "Recalling Hindsight…" : "Recalculate Policy"}
            </button>
          </div>
        }
      />

      {/* 5-Step Connected Experience-to-Policy Pipeline */}
      <section className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { step: "01", title: "Validation Experience", desc: "Successes & contradictions logged" },
          { step: "02", title: "Hindsight Retention", desc: "Outcomes retained in memory bank" },
          { step: "03", title: "Hindsight Recall", desc: "Retrieve relevant category history" },
          { step: "04", title: "Policy Recalibration", desc: "Adjust interval (7d – 365d)" },
          { step: "05", title: "Future Verification", desc: "Active & new claims inherit cadence" },
        ].map((item) => (
          <div key={item.step} className="surface-card flex items-start gap-2.5 p-3.5">
            <span className="font-mono-tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#dacbd9] bg-[#f5eff5] text-[10.5px] font-semibold text-[#704553]">
              {item.step}
            </span>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[#292229]">{item.title}</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-[#6f646b]">{item.desc}</div>
            </div>
          </div>
        ))}
      </section>

      <ErrorBanner message={error} />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_1fr]">
        {/* Left: Experience-to-Policy Transformation */}
        <section className="surface-card overflow-hidden">
          <SectionHead
            title="Hindsight Learning Transformation"
            subtitle={`Category: ${category}`}
            right={
              result && (
                <StatusPill
                  value={result.hindsight_status === "succeeded" ? "succeeded" : "failed"}
                />
              )
            }
          />
          <div className="space-y-4 p-5">
            {/* Category Selector */}
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Category to recalculate"
                className="field-input !h-8 !w-44 text-[12px]"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              {DEFAULT_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full px-2.5 py-1 text-[11px] capitalize transition ${
                    category.toLowerCase() === cat
                      ? "bg-[#704553] text-white"
                      : "border border-[#ddd3cf] bg-[#faf7f4] text-[#62575e] hover:bg-[#eee6df]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Big Before -> After Transformation Card */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-xl border border-[#ddd3cf] bg-[#faf7f4] p-5">
              <div>
                <div className="text-[11px] font-medium text-[#8b8085]">Before</div>
                <div className="text-[10.5px] text-[#8b8085]">Revalidation Interval</div>
                <div className="font-mono-tabular mt-1 text-[30px] font-semibold text-[#292229]">
                  {beforeDays} <span className="text-[15px] font-normal">days</span>
                </div>
              </div>

              <div className="flex flex-col items-center">
                <ArrowRight size={22} className="text-[#704553]" />
                {pctDelta !== 0 && (
                  <span
                    className={`font-mono-tabular mt-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                      pctDelta < 0
                        ? "bg-[#fbf4e7] text-[#8d682f]"
                        : "bg-[#eef4ec] text-[#4c6744]"
                    }`}
                  >
                    {pctDelta > 0 ? `+${pctDelta}%` : `${pctDelta}%`}
                  </span>
                )}
              </div>

              <div className="text-right">
                <div className="text-[11px] font-medium text-[#704553]">
                  After {result?.influenced_by_hindsight ? "(Adapted)" : "(Current)"}
                </div>
                <div className="text-[10.5px] text-[#8b8085]">Revalidation Interval</div>
                <div className="font-mono-tabular mt-1 text-[30px] font-semibold text-[#704553]">
                  {afterDays} <span className="text-[15px] font-normal">days</span>
                </div>
              </div>
            </div>

            {/* Explainable Rationale */}
            <div className="rounded-lg border border-[#ddd3cf] bg-[#fffcfa] p-4">
              <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.1em] text-[#704553]">
                <span>Why did it change?</span>
                {result && (
                  <span className="font-mono-tabular text-[#8b8085]">
                    {result.number_of_relevant_experiences_recalled} Hindsight experiences recalled
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#292229]">
                {result?.learning_rationale ||
                  activeProfile?.learning_explanation ||
                  "Click Recalculate Policy to query Hindsight for historical validation outcomes in this category."}
              </p>
            </div>

            {/* Actual Recalled Excerpts */}
            {result && (
              <div>
                <div className="mb-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#8b8085]">
                  Recalled Hindsight Excerpts ({result.supporting_experience_excerpts.length})
                </div>
                {result.supporting_experience_excerpts.length === 0 ? (
                  <div className="rounded-lg border border-[#ddd3cf] bg-[#faf7f4] p-3 text-[12px] text-[#8b8085]">
                    No relevant Hindsight excerpts matched this category; existing policy preserved.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {result.supporting_experience_excerpts.map((excerpt, i) => (
                      <blockquote
                        key={i}
                        className="m-0 rounded-r-lg border-l-[3px] border-[#92718f] bg-[#faf7f4] px-3.5 py-2 text-[12px] leading-relaxed text-[#62575e]"
                      >
                        {excerpt}
                      </blockquote>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right: Category Profiles & Validation History */}
        <div className="space-y-4">
          <section className="surface-card overflow-hidden">
            <SectionHead
              title="Category Policy Profiles"
              subtitle={loading ? "Loading…" : `${profiles.length} calibrated categories`}
              right={
                <button type="button" onClick={loadData} className="btn btn-sm">
                  <RefreshCw size={12} />
                </button>
              }
            />
            <div className="divide-y divide-[#ddd3cf]">
              {profiles.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#8b8085]">
                  No category profiles stored yet. Recalculate a category or run Demo Studio Stage 6.
                </div>
              ) : (
                profiles.map((p) => {
                  const delta = p.current_recommended_interval - p.previous_interval;
                  return (
                    <button
                      key={p.category}
                      type="button"
                      onClick={() => setCategory(p.category)}
                      className={`flex w-full items-center justify-between px-4 py-3 text-left transition hover:bg-[#faf7f4] ${
                        category.toLowerCase() === p.category ? "bg-[#f5ede7]" : ""
                      }`}
                    >
                      <div className="min-w-0 pr-3">
                        <div className="text-[13px] font-semibold capitalize text-[#292229]">
                          {p.category}
                        </div>
                        <div className="font-mono-tabular mt-0.5 text-[11px] text-[#8b8085]">
                          Interval: {p.previous_interval}d → {p.current_recommended_interval}d ·{" "}
                          {p.successful_validations} pass / {p.failed_validations} fail
                        </div>
                      </div>
                      <span
                        className={`font-mono-tabular rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          delta < 0
                            ? "bg-[#fbf4e7] text-[#8d682f]"
                            : delta > 0
                            ? "bg-[#eef4ec] text-[#4c6744]"
                            : "bg-[#f3f0f2] text-[#8b8085]"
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
            <div className="max-h-64 divide-y divide-[#ddd3cf] overflow-y-auto">
              {history.length === 0 ? (
                <div className="p-6 text-center text-[12px] text-[#8b8085]">
                  No validation events recorded yet.
                </div>
              ) : (
                history.map((evt) => (
                  <div key={evt.id} className="px-4 py-2.5 text-[12px]">
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill value={evt.validation_outcome} />
                      <span className="font-mono-tabular text-[10.5px] text-[#8b8085]">
                        {formatDateTime(evt.timestamp)}
                      </span>
                    </div>
                    <div className="mt-1 text-[#62575e]">
                      <span className="font-mono-tabular text-[11px] text-[#8b8085]">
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
      </div>
    </div>
  );
}
