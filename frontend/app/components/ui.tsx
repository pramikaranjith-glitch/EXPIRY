"use client";

import React from "react";

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  artworkSrc,
  artworkAlt,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  artworkSrc?: string;
  artworkAlt?: string;
  actions?: React.ReactNode;
}) {
  return (
    <section className="page-hero-banner">
      <div className="page-hero-copy">
        {eyebrow && <div className="eyebrow-label">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
        {actions && <div className="mt-4 flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
      {artworkSrc && (
        <div className="page-hero-art-box">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={artworkSrc} alt={artworkAlt || title} />
        </div>
      )}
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
