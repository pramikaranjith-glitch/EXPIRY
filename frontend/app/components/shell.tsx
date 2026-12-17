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
import { StatusPill } from "./ui";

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
            className="fixed inset-0 z-30 bg-[#292229]/40 backdrop-blur-[1px] md:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}

        <aside className={`expiry-sidebar ${mobileOpen ? "mobile-open" : ""}`}>
          <Link href="/" className="expiry-brand" onClick={() => setMobileOpen(false)}>
            <div className="expiry-brand-mark" aria-hidden="true">
              <CortexEmblem />
            </div>
            <div className="expiry-brand-copy">
              <div className="expiry-brand-title">expiry.</div>
              <div className="expiry-brand-sub">Temporal knowledge intelligence</div>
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
                      <Icon size={18} strokeWidth={1.75} />
                      <span className="nav-link-label">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>

          <Link href="/status" className="sidebar-health" onClick={() => setMobileOpen(false)}>
            <span className={`health-dot ${backendState}`} />
            <div className="sidebar-health-copy">
              <div className="text-[13.5px] font-medium text-[#f7f0ec]">Infrastructure</div>
              <div className="mt-0.5 text-[12px] text-[#cbbdc5]">{statusHeadline}</div>
            </div>
          </Link>

          <button
            type="button"
            className="collapse-toggle"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            <ChevronLeft size={14} />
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
                {mobileOpen ? <X size={16} /> : <Menu size={16} />}
              </button>
              <div className="breadcrumb">
                <Link href="/" className="breadcrumb-root hover:text-[#704553]">
                  EXPIRY
                </Link>
                <span className="text-[#c5b9b2]">/</span>
                <span className="font-medium text-[#292229]">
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
                className="live-connectivity-pill"
                title="Single authoritative backend & Hindsight connectivity state"
              >
                <span className={`health-dot !mt-0 ${backendState}`} />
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
                  <Bell size={15} />
                  {attentionItems.length > 0 && <span className="bell-badge" />}
                </button>

                {bellOpen && (
                  <div
                    className="surface-card absolute right-0 top-10 z-50 w-80 overflow-hidden"
                    style={{ boxShadow: "var(--shadow-floating)" }}
                  >
                    <div className="section-header">
                      <div className="section-title">Attention Queue</div>
                      <span className="font-mono-tabular text-[11px] text-[#8b8085]">
                        {attentionItems.length}
                      </span>
                    </div>
                    <div className="max-h-72 overflow-y-auto">
                      {attentionItems.length === 0 ? (
                        <div className="p-5 text-center text-[12px] text-[#8b8085]">
                          All active memories are currently valid.
                        </div>
                      ) : (
                        attentionItems.slice(0, 6).map((item) => (
                          <Link
                            key={item.id}
                            href={`/vault?memory=${encodeURIComponent(item.id)}`}
                            onClick={() => setBellOpen(false)}
                            className="flex items-start justify-between gap-2 border-b border-[#ddd3cf] px-4 py-2.5 hover:bg-[#faf7f4]"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-[12px] font-medium text-[#292229]">
                                {item.title}
                              </div>
                              <div className="mt-0.5 text-[10.5px] text-[#8b8085]">
                                {item.category} · v{item.version}
                              </div>
                            </div>
                            <StatusPill value={item.status} />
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
                  <div
                    className="surface-card absolute right-0 top-10 z-50 w-56 overflow-hidden p-1.5"
                    style={{ boxShadow: "var(--shadow-floating)" }}
                  >
                    <div className="border-b border-[#ddd3cf] px-3 py-2">
                      <div className="text-[12px] font-semibold text-[#292229]">EXPIRY Observatory</div>
                      <div className="text-[10.5px] text-[#8b8085]">{statusHeadline}</div>
                    </div>
                    <Link
                      href="/add-memory"
                      onClick={() => setProfileOpen(false)}
                      className="mt-1 flex items-center gap-2 rounded-md px-3 py-2 text-[12px] hover:bg-[#f5ede7]"
                    >
                      <Plus size={13} className="text-[#704553]" />
                      Add Memory
                    </Link>
                    <Link
                      href="/demo"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-md px-3 py-2 text-[12px] hover:bg-[#f5ede7]"
                    >
                      <FlaskConical size={13} className="text-[#704553]" />
                      Open Demo Studio
                    </Link>
                    <Link
                      href="/status"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-md px-3 py-2 text-[12px] hover:bg-[#f5ede7]"
                    >
                      <Activity size={13} className="text-[#704553]" />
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
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#292229]/35 px-4 pt-20 backdrop-blur-[2px]"
            onClick={() => setSearchOpen(false)}
          >
            <div
              className="surface-card w-full max-w-xl overflow-hidden"
              style={{ boxShadow: "var(--shadow-floating)" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-2.5 border-b border-[#ddd3cf] px-4 py-3">
                <Search size={16} className="text-[#8b8085]" />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Jump to a workspace page or search live memories…"
                  className="w-full border-0 bg-transparent text-[13.5px] outline-none"
                />
                <button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="rounded px-1.5 py-0.5 text-[11px] text-[#8b8085] hover:bg-[#eee6df]"
                >
                  ESC
                </button>
              </div>
              <div className="max-h-96 overflow-y-auto p-2">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8b8085]">
                  Pages
                </div>
                <div className="grid grid-cols-2 gap-1 px-1 pb-2 sm:grid-cols-3">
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
                          className="flex items-center gap-2 rounded-md px-2.5 py-2 text-left text-[12px] text-[#292229] hover:bg-[#f5ede7]"
                        >
                          <Icon size={14} className="text-[#704553]" />
                          <span>{p.label}</span>
                        </button>
                      );
                    })}
                </div>
                <div className="border-t border-[#ddd3cf] px-2.5 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8b8085]">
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
                    className="flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-2 text-left hover:bg-[#f5ede7]"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-medium text-[#292229]">
                        {m.title}
                      </div>
                      <div className="truncate text-[11px] text-[#8b8085]">
                        {m.category} · {m.content}
                      </div>
                    </div>
                    <StatusPill value={m.status} />
                  </button>
                ))}
                {filteredSearchMemories.length === 0 && (
                  <div className="px-3 py-4 text-center text-[12px] text-[#8b8085]">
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

function CortexEmblem() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#e4cbb8" strokeWidth="1.6">
      <polygon points="12 2.5 20.5 7.5 12 12.5 3.5 7.5" fill="rgba(216,189,167,0.22)" />
      <path d="M3.5 12L12 17L20.5 12" />
      <path d="M3.5 16.5L12 21.5L20.5 16.5" opacity="0.72" />
    </svg>
  );
}
