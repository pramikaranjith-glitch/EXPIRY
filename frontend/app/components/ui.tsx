"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Terminal,
  X,
} from "lucide-react";

export interface TutorialGuide {
  title?: string;
  whatItDoes: string;
  whyItMatters: string;
  howToUse: string[];
  whatHappensNext: string;
  nextStepLabel: string;
  nextStepHref: string;
}

export function isDemoRecord(title?: string | null): boolean {
  if (!title) return false;
  return /\b(fictional\s*demo|demo\s*scenario|sample\s*data)\b/i.test(title);
}

/** Display-only title formatter: strips verbose demo prefixes & repeated replacement suffixes without mutating stored data. */
export function formatMemoryTitle(title?: string | null): string {
  if (!title) return "";
  let cleaned = title
    .replace(/^FICTIONAL\s+DEMO:\s*/i, "")
    .replace(/(\s*\(replacement\))+/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  // Clean up well-known verbose demo claim titles for crisp enterprise scannability
  if (/^payment\s+api\s+v2(\s+supported)?$/i.test(cleaned)) {
    cleaned = "Payment API v2 (Checkout)";
  } else if (/^payment\s+api\s+v3(\s+required|\s+supported)?$/i.test(cleaned)) {
    cleaned = "Payment API v3 (Checkout)";
  } else if (/^payment\s+sdk(\s+checkout)?(\s+dependency)?$/i.test(cleaned)) {
    cleaned = "Payment SDK (Checkout)";
  }
  return cleaned;
}

export function DemoBadge({ label = "Sample Data" }: { label?: string }) {
  return <span className="demo-badge">{label}</span>;
}

/** Kept as a no-op to preserve imports without deleting asset files or rendering decorative imagery. */
export function HeroArtwork(_props: {
  src: string;
  alt: string;
  variant?: "hero" | "banner";
}) {
  void _props;
  return null;
}

export function HowItWorksDrawer({
  guide,
  open,
  onClose,
}: {
  guide: TutorialGuide;
  open: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#202d45]/25"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={guide.title || "How it works"}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-[#e5e7eb] bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex h-[52px] shrink-0 items-center justify-between border-b border-[#e5e7eb] px-5">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#202d45]">
            <BookOpen size={15} className="text-[#202d45]" />
            {guide.title || "How it works"}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guide"
            className="grid h-7 w-7 place-items-center rounded-[6px] border border-[#e5e7eb] text-[#475467] hover:bg-[#f2f4f8] hover:text-[#202d45]"
          >
            <X size={14} />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-[13px] leading-relaxed text-[#475467]">
          <div>
            <div className="eyebrow-label mb-1.5">Overview</div>
            <p className="text-[#202d45]">{guide.whatItDoes}</p>
          </div>

          <div className="border-t border-[#e5e7eb] pt-4">
            <div className="eyebrow-label mb-1.5">Why it matters</div>
            <p>{guide.whyItMatters}</p>
          </div>

          <div className="border-t border-[#e5e7eb] pt-4">
            <div className="eyebrow-label mb-2">Workflow steps</div>
            <ol className="list-decimal space-y-1.5 pl-4 text-[#202d45]">
              {guide.howToUse.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
          </div>

          <div className="border-t border-[#e5e7eb] pt-4">
            <div className="eyebrow-label mb-1.5">What happens next</div>
            <p>{guide.whatHappensNext}</p>
          </div>
        </div>

        <div className="shrink-0 border-t border-[#e5e7eb] bg-[#f8f9fc] p-4">
          <Link
            href={guide.nextStepHref}
            onClick={onClose}
            className="btn btn-primary w-full"
          >
            {guide.nextStepLabel}
            <ArrowRight size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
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
  const [guideOpen, setGuideOpen] = useState(false);

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e5e7eb] pb-3.5">
        <div className="min-w-0">
          {eyebrow && <div className="eyebrow-label mb-0.5">{eyebrow}</div>}
          <h1 className="text-[20px] font-semibold leading-tight tracking-[-0.02em] text-[#202d45]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 max-w-3xl text-[13px] text-[#667085]">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {tutorial && (
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="btn"
            >
              <BookOpen size={13} className="text-[#667085]" />
              How it works
            </button>
          )}
          {actions}
        </div>
      </div>

      {tutorial && (
        <HowItWorksDrawer
          guide={tutorial}
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
        />
      )}
    </div>
  );
}

/** Compact contextual trigger for pages that render a guide inline. */
export function HowItWorksCard({
  guide,
  defaultOpen = false,
}: {
  guide: TutorialGuide;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn btn-sm"
      >
        <BookOpen size={13} className="text-[#667085]" />
        {guide.title || "How it works"}
      </button>
      <HowItWorksDrawer
        guide={guide}
        open={open}
        onClose={() => setOpen(false)}
      />
    </div>
  );
}

export interface MetricItem {
  label: string;
  value: React.ReactNode;
  meta?: React.ReactNode;
  dotColor?: string;
}

export function MetricStrip({
  items,
  ariaLabel = "Metrics",
}: {
  items: MetricItem[];
  ariaLabel?: string;
}) {
  const colsClass =
    items.length === 4
      ? "grid-cols-2 lg:grid-cols-4"
      : items.length === 3
      ? "grid-cols-1 sm:grid-cols-3"
      : items.length === 5
      ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-5"
      : "grid-cols-2 md:grid-cols-3 lg:grid-cols-6";

  return (
    <section
      aria-label={ariaLabel}
      className={`grid overflow-hidden rounded-[8px] border border-[#e5e7eb] bg-white ${colsClass}`}
    >
      {items.map((item, idx) => (
        <div
          key={item.label}
          className={`px-4 py-3 ${
            idx > 0 ? "border-t border-[#e5e7eb] lg:border-l lg:border-t-0" : ""
          } ${idx === 1 ? "border-l border-t-0 lg:border-l" : ""} ${
            idx === 3 && items.length === 4 ? "border-l lg:border-l" : ""
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-[11.5px] font-medium text-[#667085]">
            <span>{item.label}</span>
            {item.dotColor && (
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.dotColor }}
              />
            )}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono-tabular text-[16px] font-semibold text-[#202d45]">
              {item.value}
            </span>
            {item.meta && (
              <span className="font-mono-tabular text-[11.5px] text-[#667085]">
                {item.meta}
              </span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}

export function StatusBadge({
  value,
  label: customLabel,
}: {
  value?: string | null;
  label?: string;
}) {
  const normalized = (value || "unverified").toLowerCase();
  const label = customLabel || normalized.replace(/_/g, " ");
  return (
    <span className={`status-pill ${normalized}`}>
      <span className="status-pill-dot" />
      {label}
    </span>
  );
}

export const StatusPill = StatusBadge;

export function FormField({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={htmlFor} className="field-label !mb-0">
          {label}
        </label>
        {hint && (
          <span className="font-mono-tabular text-[11px] text-[#667085]">
            {hint}
          </span>
        )}
      </div>
      {children}
    </div>
  );
}

export function DataTable({
  headers,
  children,
  empty,
}: {
  headers: Array<{ label: string; align?: "left" | "right" }>;
  children: React.ReactNode;
  empty?: React.ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[460px] border-collapse text-left">
        <thead>
          <tr className="border-b border-[#e5e7eb] bg-[#f8f9fc] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#667085]">
            {headers.map((h) => (
              <th
                key={h.label}
                className={`px-4 py-2 ${h.align === "right" ? "text-right" : ""}`}
              >
                {h.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e5e7eb] text-[13px]">{children}</tbody>
      </table>
      {empty}
    </div>
  );
}

export function DiffViewer({
  oldLabel,
  oldStatus,
  newLabel,
  newStatus,
  emptyMessage = "Submit incoming evidence to compute a claim version diff.",
}: {
  oldLabel: string;
  oldStatus?: string | null;
  newLabel?: string | null;
  newStatus?: string | null;
  emptyMessage?: string;
}) {
  return (
    <div className="font-mono-tabular divide-y divide-[#e5e7eb] text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#fef3f2]/70 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2 text-[#b42318]">
          <span className="select-none font-semibold">−</span>
          <span className="truncate font-medium">{oldLabel}</span>
        </div>
        <StatusBadge value={oldStatus || "valid"} />
      </div>

      {newLabel ? (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#ecfdf3]/75 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2 text-[#067647]">
            <span className="select-none font-semibold">+</span>
            <span className="truncate font-medium">{newLabel}</span>
          </div>
          <StatusBadge value={newStatus || "valid"} />
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 bg-[#f8f9fc] px-4 py-2.5 text-[#667085]">
          <div className="flex items-center gap-2">
            <span className="select-none font-semibold">+</span>
            <span>{emptyMessage}</span>
          </div>
          <span className="h-5 w-20 rounded-[6px] bg-[#e5e7eb]/70" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

export function AgentReport({
  title,
  handle,
  status,
  meta,
  children,
}: {
  title: string;
  handle?: string;
  status?: string | null;
  meta?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-[8px] border border-[#e5e7eb] bg-[#f8f9fc]/60 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[12.5px] font-semibold text-[#202d45]">{title}</div>
          {handle && (
            <div className="font-mono-tabular truncate text-[11px] text-[#667085]">
              {handle}
            </div>
          )}
        </div>
        {status && <StatusBadge value={status} />}
      </div>
      {meta && (
        <div className="font-mono-tabular mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-[#e5e7eb] pb-2 text-[11px] text-[#667085]">
          {meta}
        </div>
      )}
      <div className="mt-2.5 flex-1 text-[13px] leading-relaxed text-[#374151]">
        {children}
      </div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-4 py-6 text-center">
      <div className="text-[13px] font-medium text-[#202d45]">{title}</div>
      {description && (
        <p className="mx-auto mt-1 max-w-md text-[12px] text-[#667085]">
          {description}
        </p>
      )}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function LogDrawer({
  title,
  countLabel,
  defaultOpen = false,
  children,
}: {
  title: string;
  countLabel?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="overflow-hidden rounded-[8px] border border-[#e5e7eb] bg-white">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 bg-[#f8f9fc] px-3.5 py-2 text-left text-[12px] font-medium text-[#374151] hover:bg-[#f2f4f8]"
      >
        <span className="flex items-center gap-2">
          <Terminal size={13} className="text-[#667085]" />
          <span>{title}</span>
          {countLabel && (
            <span className="font-mono-tabular rounded-[4px] border border-[#e5e7eb] bg-white px-1.5 py-0.5 text-[11px] text-[#667085]">
              {countLabel}
            </span>
          )}
        </span>
        {open ? (
          <ChevronUp size={14} className="text-[#667085]" />
        ) : (
          <ChevronDown size={14} className="text-[#667085]" />
        )}
      </button>
      {open && (
        <div className="max-h-72 overflow-y-auto border-t border-[#e5e7eb] bg-[#202d45] p-3.5 font-mono-tabular text-[12px] leading-relaxed text-[#e5e7eb]">
          {children}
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
    <section className="surface-card overflow-hidden">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[#f8f9fc]"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && (
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[#e5e7eb] bg-[#f8f9fc] text-[#475467]">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13.5px] font-semibold text-[#202d45]">
                {title}
              </span>
              {badge && (
                <span className="font-mono-tabular rounded-[4px] border border-[#e5e7eb] bg-[#f2f4f8] px-1.5 py-0.5 text-[11px] font-medium text-[#475467]">
                  {badge}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="mt-0.5 text-[12px] text-[#667085]">{subtitle}</p>
            )}
          </div>
        </div>
        <span className="btn btn-sm shrink-0">
          {isOpen ? (
            <>
              Collapse <ChevronUp size={13} />
            </>
          ) : (
            <>
              Expand <ChevronDown size={13} />
            </>
          )}
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-[#e5e7eb] bg-white p-4">{children}</div>
      )}
    </section>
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
      <div className="min-w-0">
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
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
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
