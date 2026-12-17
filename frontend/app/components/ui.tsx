"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookOpen, ChevronDown, ChevronUp, Sparkles } from "lucide-react";

export interface TutorialGuide {
  title?: string;
  whatItDoes: string;
  whyItMatters: string;
  howToUse: string[];
  whatHappensNext: string;
  nextStepLabel: string;
  nextStepHref: string;
}

export function formatMemoryTitle(title?: string | null): string {
  if (!title) return "";
  return title
    .replace(/(\s*\(replacement\))+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function HeroArtwork({
  src,
  alt,
  variant = "banner",
}: {
  src: string;
  alt: string;
  variant?: "hero" | "banner";
}) {
  return (
    <div className={variant === "hero" ? "overview-hero-art" : "page-hero-art-box"}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="seamless-artwork" />
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  artworkSrc,
  artworkAlt,
  actions,
  tutorial,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  artworkSrc?: string;
  artworkAlt?: string;
  actions?: React.ReactNode;
  tutorial?: TutorialGuide;
}) {
  return (
    <div className="mb-6">
      <section className="page-hero-banner">
        <div className="page-hero-copy">
          {eyebrow && <div className="eyebrow-label">{eyebrow}</div>}
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
          {actions && <div className="mt-6 flex flex-wrap items-center gap-3">{actions}</div>}
        </div>
        {artworkSrc && <HeroArtwork src={artworkSrc} alt={artworkAlt || title} variant="banner" />}
      </section>

      {tutorial && <HowItWorksCard guide={tutorial} />}
    </div>
  );
}

export function HowItWorksCard({
  guide,
  defaultOpen = false,
}: {
  guide: TutorialGuide;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border-2 border-[#d4c6bf] bg-[#faf7f4] transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="flex flex-1 items-center gap-3 text-left"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#c8b2bc] bg-[#f4eaee] text-[#704553]">
            <BookOpen size={18} strokeWidth={1.85} />
          </span>
          <div>
            <div className="text-[16px] font-semibold text-[#261e25]">
              {guide.title || "How It Works"}
            </div>
            <div className="text-[14px] text-[#685c63]">{guide.whatItDoes}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="btn btn-sm shrink-0"
          aria-expanded={open}
        >
          {open ? (
            <>
              Hide Guide <ChevronUp size={16} />
            </>
          ) : (
            <>
              Read Tutorial <ChevronDown size={16} />
            </>
          )}
        </button>
      </div>

      {open && (
        <div className="border-t-2 border-[#e3d7d1] bg-[#fffcfa] px-6 py-5">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
            <div>
              <div className="text-[13px] font-semibold uppercase tracking-[0.11em] text-[#704553]">
                Why It Matters
              </div>
              <p className="mt-2 text-[15.5px] leading-relaxed text-[#534750]">
                {guide.whyItMatters}
              </p>
            </div>

            <div>
              <div className="text-[13px] font-semibold uppercase tracking-[0.11em] text-[#704553]">
                How To Do It
              </div>
              <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-[15px] leading-relaxed text-[#261e25]">
                {guide.howToUse.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>
            </div>

            <div>
              <div className="text-[13px] font-semibold uppercase tracking-[0.11em] text-[#704553]">
                What Happens Next
              </div>
              <p className="mt-2 text-[15.5px] leading-relaxed text-[#534750]">
                {guide.whatHappensNext}
              </p>
            </div>

            <div className="flex flex-col justify-between rounded-xl border border-[#ddd0c9] bg-[#faf7f4] p-4">
              <div>
                <div className="flex items-center gap-1.5 text-[13px] font-semibold uppercase tracking-[0.11em] text-[#704553]">
                  <Sparkles size={14} /> Explore Next
                </div>
                <p className="mt-1.5 text-[14.5px] text-[#534750]">
                  Continue your workflow directly to the connected capability.
                </p>
              </div>
              <Link href={guide.nextStepHref} className="btn btn-sm btn-primary mt-3 w-full">
                {guide.nextStepLabel}
                <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function DisclosureSection({
  title,
  subtitle,
  badge,
  icon,
  defaultOpen = false,
  open: controlledOpen,
  onToggle,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onToggle?: (next: boolean) => void;
  children: React.ReactNode;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  function toggle() {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    onToggle?.(next);
  }

  return (
    <section className="interactive-card overflow-hidden">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left hover:bg-[#faf7f4]"
      >
        <div className="flex min-w-0 items-center gap-3.5">
          {icon && (
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#d4c6bf] bg-[#faf7f4] text-[#704553]">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-[20px] font-semibold tracking-tight text-[#261e25]">
                {title}
              </span>
              {badge && (
                <span className="font-mono-tabular rounded-full border border-[#d4c6bf] bg-[#faf7f4] px-3 py-0.5 text-[13px] font-medium text-[#534750]">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && <p className="mt-0.5 text-[15px] text-[#685c63]">{subtitle}</p>}
          </div>
        </div>
        <span className="btn btn-sm shrink-0">
          {isOpen ? (
            <>
              Collapse <ChevronUp size={16} />
            </>
          ) : (
            <>
              Expand <ChevronDown size={16} />
            </>
          )}
        </span>
      </button>

      {isOpen && <div className="border-t-2 border-[#e3d7d1] bg-[#fffcfa] p-6">{children}</div>}
    </section>
  );
}

export function StatusPill({ value }: { value?: string | null }) {
  const normalized = (value || "unverified").toLowerCase();
  const label = normalized.replace(/_/g, " ");
  return (
    <span className={`status-pill ${normalized}`}>
      <span className="status-pill-dot" />
      {label}
    </span>
  );
}

export function SectionHead({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="section-header">
      <div>
        <div className="section-title">{title}</div>
        {subtitle && <div className="section-subtitle">{subtitle}</div>}
      </div>
      {right}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  if (!message) return null;
  return <div className="error-banner">{message}</div>;
}

export function SuccessBanner({ message }: { message: string }) {
  if (!message) return null;
  return <div className="success-banner">{message}</div>;
}

export function formatShortDate(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDaysDelta(value?: string | null): string {
  if (!value) return "Unscheduled";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  const diffDays = Math.round((d.getTime() - Date.now()) / 86400000);
  if (diffDays === 0) return "Due today";
  if (diffDays > 0) return `In ${diffDays}d`;
  return `${Math.abs(diffDays)}d overdue`;
}
