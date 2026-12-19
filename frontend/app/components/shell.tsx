"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  BrainCircuit,
  ChevronLeft,
  CircleGauge,
  Clock3,
  FileCheck2,
  FlaskConical,
  Menu,
  Network,
  Plus,
  Search,
  ShieldCheck,
  Vault,
  X,
} from "lucide-react";
import { expiryApi } from "../lib/api";
import type { HealthResponse, MemoryRecord } from "../lib/types";
import { StatusBadge, formatMemoryTitle } from "./ui";

interface HealthContextValue {
  health: HealthResponse | null;
  healthError: boolean;
  refreshHealth: () => Promise<void>;
}

const HealthContext = createContext<HealthContextValue>({
  health: null,
  healthError: false,
  refreshHealth: async () => {},
});

export function useAppHealth() {
  return useContext(HealthContext);
}

interface NavItem {
  id: string;
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: "Workspace",
    items: [
      { id: "overview", href: "/", label: "Overview", icon: CircleGauge },
      { id: "vault", href: "/vault", label: "Memory Vault", icon: Vault },
      { id: "evidence", href: "/evidence", label: "Evidence Centre", icon: FileCheck2 },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { id: "impact", href: "/impact", label: "Impact Atlas", icon: Network },
      { id: "learning", href: "/learning", label: "Learning Lab", icon: BrainCircuit },
      { id: "simulator", href: "/simulator", label: "Time Simulator", icon: Clock3 },
      { id: "trust", href: "/trust", label: "Trust Query", icon: ShieldCheck },
    ],
  },
  {
    label: "Demo",
    items: [{ id: "demo", href: "/demo", label: "Demo Studio", icon: FlaskConical }],
  },
  {
    label: "System",
    items: [{ id: "status", href: "/status", label: "System Status", icon: Activity }],
  },
];

const PAGE_TITLES: Record<string, string> = {
  overview: "Overview",
  vault: "Memory Vault",
  "add-memory": "Add Memory",
  evidence: "Evidence Centre",
  impact: "Impact Atlas",
  learning: "Learning Lab",
  simulator: "Time Simulator",
  trust: "Trust Query",
  demo: "Demo Studio",
  status: "System Status",
};

export function AppShell({
  section,
  children,
}: {
  section: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState(false);
  const [attentionItems, setAttentionItems] = useState<MemoryRecord[]>([]);
  const [allMemories, setAllMemories] = useState<MemoryRecord[]>([]);
  const [bellOpen, setBellOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const refreshHealth = useCallback(async () => {
    try {
      const [h, m] = await Promise.all([
        expiryApi.health(),
        expiryApi.memories(100).catch(() => ({ items: [], count: 0 })),
      ]);
      setHealth(h);
      setHealthError(false);
      const items = m.items || [];
      setAllMemories(items);
      setAttentionItems(items.filter((item) => item.status && item.status !== "valid"));
    } catch {
      setHealthError(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      expiryApi.health().catch(() => null),
      expiryApi.memories(100).catch(() => ({ items: [], count: 0 })),
    ]).then(([h, m]) => {
      if (!active) return;
      if (h) {
        setHealth(h);
        setHealthError(false);
      } else {
        setHealthError(true);
      }
      const items = m.items || [];
      setAllMemories(items);
      setAttentionItems(items.filter((item) => item.status && item.status !== "valid"));
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setSearchOpen(false);
        setBellOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [section]);

  const backendState = healthError
    ? "offline"
    : health?.database === "reachable" && health?.hindsight?.reachable
    ? "online"
    : "degraded";

  const statusHeadline =
    backendState === "online"
      ? "All systems healthy"
      : backendState === "degraded"
      ? "Degraded connectivity"
      : "Backend unreachable";

  const hindsightPillLabel = healthError
    ? "Backend Offline"
    : health?.hindsight?.reachable
    ? "Hindsight Connected"
    : health
    ? "Hindsight Offline"
    : "Checking Hindsight";

  const filteredSearchMemories = allMemories.filter((m) =>
    `${m.title} ${m.content} ${m.category} ${m.subject || ""}`
      .toLowerCase()
      .includes(searchQuery.trim().toLowerCase())
  );

  const flatPages = NAV_GROUPS.flatMap((g) => g.items);

  return (
    <HealthContext.Provider value={{ health, healthError, refreshHealth }}>
      <div className={`expiry-shell ${collapsed ? "collapsed" : ""}`}>
        {mobileOpen && (
          <div
            className="fixed inset-0 z-30 bg-[#202d45]/25 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside className={`expiry-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
          <Link href="/" className="expiry-brand" onClick={() => setMobileOpen(false)}>
            <div className="expiry-brand-mark" aria-hidden="true">
              <ShieldCheck size={16} strokeWidth={2} />
            </div>
            <div className="expiry-brand-copy flex items-center gap-2">
              <span className="expiry-brand-title">EXPIRY</span>
              <span className="expiry-brand-tag">v0.2</span>
            </div>
          </Link>

          <nav className="expiry-nav" aria-label="Primary Navigation">
            {NAV_GROUPS.map((group) => (
              <div key={group.label} className="nav-group">
                <div className="nav-heading">{group.label}</div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    section === item.id || (section === "add-memory" && item.id === "vault");
                  return (
                    <Link
                      key={item.id}
                      href={item.href}
                      className={`nav-link ${isActive ? "active" : ""}`}
                      title={item.label}
                      onClick={() => setMobileOpen(false)}
                    >
                      <Icon
                        size={14}
                        strokeWidth={1.85}
                        className={isActive ? "text-[#202d45]" : "text-[#667085]"}
                      />
                      <span className="nav-link-label">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <Link href="/status" className="sidebar-health" onClick={() => setMobileOpen(false)}>
            <span className={`health-dot ${backendState}`} />
            <div className="sidebar-health-copy min-w-0">
              <div className="text-[12px] font-semibold text-[#202d45]">Infrastructure</div>
              <div className="truncate text-[11.5px] text-[#667085]">{statusHeadline}</div>
            </div>
          </Link>

          <button
            type="button"
            className="collapse-toggle"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronLeft size={12} />
          </button>
        </aside>

        <div className="expiry-main">
          <header className="expiry-topbar">
            <div className="topbar-left">
              <button
                type="button"
                className="mobile-menu-btn"
                onClick={() => setMobileOpen((v) => !v)}
                aria-label="Toggle navigation menu"
              >
                {mobileOpen ? <X size={15} /> : <Menu size={15} />}
              </button>
              <div className="breadcrumb">
                <Link href="/" className="breadcrumb-root hover:text-[#202d45]">
                  EXPIRY
                </Link>
                <span className="text-[#d1d5db]">/</span>
                <span className="font-semibold text-[#202d45]">
                  {PAGE_TITLES[section] || section}
                </span>
              </div>
            </div>

            <div className="topbar-right">
              <button
                type="button"
                className="quick-search-trigger"
                onClick={() => setSearchOpen(true)}
              >
                <span className="flex items-center gap-2">
                  <Search size={13} />
                  <span>Search memories, decisions…</span>
                </span>
                <kbd>⌘K</kbd>
              </button>

              <Link
                href="/status"
                className={`live-connectivity-pill ${backendState}`}
                title="Live backend & Hindsight connectivity state"
              >
                <span className={`health-dot ${backendState}`} />
                <span>{hindsightPillLabel}</span>
              </Link>

              <div className="relative">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Attention notifications"
                  onClick={() => {
                    setBellOpen((v) => !v);
                    setProfileOpen(false);
                  }}
                >
                  <Bell size={14} />
                  {attentionItems.length > 0 && <span className="bell-badge" />}
                </button>

                {bellOpen && (
                  <div className="surface-card absolute right-0 top-9 z-50 w-80 overflow-hidden shadow-lg">
                    <div className="section-header">
                      <div className="section-title">Attention Queue</div>
                      <span className="font-mono-tabular text-[11px] text-[#667085]">
                        {attentionItems.length}
                      </span>
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {attentionItems.length === 0 ? (
                        <div className="p-4 text-center text-[12px] text-[#667085]">
                          All active memories are currently valid.
                        </div>
                      ) : (
                        attentionItems.slice(0, 6).map((item) => (
                          <Link
                            key={item.id}
                            href={`/vault?memory=${encodeURIComponent(item.id)}`}
                            onClick={() => setBellOpen(false)}
                            className="flex items-start justify-between gap-2 border-b border-[#e5e7eb] px-3.5 py-2.5 last:border-0 hover:bg-[#f8f9fc]"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[12.5px] font-medium text-[#202d45]">
                                {formatMemoryTitle(item.title)}
                              </div>
                              <div className="font-mono-tabular mt-0.5 text-[11px] text-[#667085]">
                                {item.category} · Rev {item.version}
                                {item.value ? ` · ${item.value}` : ""}
                              </div>
                            </div>
                            <StatusBadge value={item.status} />
                          </Link>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((v) => !v);
                    setBellOpen(false);
                  }}
                  className="avatar-monogram"
                  aria-label="Workspace actions"
                >
                  P
                </button>
                {profileOpen && (
                  <div className="surface-card absolute right-0 top-9 z-50 w-56 overflow-hidden p-1 shadow-lg">
                    <div className="border-b border-[#e5e7eb] px-2.5 py-2">
                      <div className="text-[12.5px] font-semibold text-[#202d45]">
                        EXPIRY Console
                      </div>
                      <div className="text-[11.5px] text-[#667085]">{statusHeadline}</div>
                    </div>
                    <Link
                      href="/add-memory"
                      onClick={() => setProfileOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#202d45] hover:bg-[#f2f4f8]"
                    >
                      <Plus size={13} className="text-[#202d45]" />
                      Add Memory
                    </Link>
                    <Link
                      href="/demo"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#202d45] hover:bg-[#f2f4f8]"
                    >
                      <FlaskConical size={13} className="text-[#475467]" />
                      Demo Studio
                    </Link>
                    <Link
                      href="/status"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[12.5px] font-medium text-[#202d45] hover:bg-[#f2f4f8]"
                    >
                      <Activity size={13} className="text-[#475467]" />
                      System Diagnostics
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </header>

          <main className="expiry-content">{children}</main>
        </div>

        {searchOpen && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#202d45]/25 px-4 pt-16"
            onClick={() => setSearchOpen(false)}
          >
            <div
              className="surface-card w-full max-w-xl overflow-hidden shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 border-b border-[#e5e7eb] px-3.5 py-2.5">
                <Search size={14} className="text-[#667085]" />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Jump to a page or search memories…"
                  className="w-full border-0 bg-transparent text-[13px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="rounded-[4px] border border-[#e5e7eb] px-1.5 py-0.5 font-mono-tabular text-[10.5px] text-[#667085] hover:bg-[#f2f4f8]"
                >
                  ESC
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto p-2">
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#667085]">
                  Pages
                </div>
                <div className="grid grid-cols-2 gap-1 pb-2 sm:grid-cols-3">
                  {flatPages
                    .filter((p) => p.label.toLowerCase().includes(searchQuery.trim().toLowerCase()))
                    .map((p) => {
                      const Icon = p.icon;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSearchOpen(false);
                            router.push(p.href);
                          }}
                          className="flex items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[12.5px] font-medium text-[#202d45] hover:bg-[#f2f4f8]"
                        >
                          <Icon size={13} className="text-[#475467]" />
                          <span>{p.label}</span>
                        </button>
                      );
                    })}
                </div>
                <div className="border-t border-[#e5e7eb] px-2 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#667085]">
                  Memories ({filteredSearchMemories.length})
                </div>
                {filteredSearchMemories.slice(0, 8).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      router.push(`/vault?memory=${encodeURIComponent(m.id)}`);
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-[6px] px-2.5 py-2 text-left hover:bg-[#f2f4f8]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-medium text-[#202d45]">
                        {formatMemoryTitle(m.title)}
                      </div>
                      <div className="truncate text-[11.5px] text-[#667085]">
                        {m.category} · {m.content}
                      </div>
                    </div>
                    <StatusBadge value={m.status} />
                  </button>
                ))}
                {filteredSearchMemories.length === 0 && (
                  <div className="px-3 py-4 text-center text-[12px] text-[#667085]">
                    No memories match &ldquo;{searchQuery}&rdquo;.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </HealthContext.Provider>
  );
}
