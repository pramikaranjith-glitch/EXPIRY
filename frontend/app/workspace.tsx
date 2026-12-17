"use client";

import React, { Suspense } from "react";
import { AppShell } from "./components/shell";
import { OverviewPage } from "./pages/overview-page";
import { AddMemoryPage, VaultPage } from "./pages/vault-page";
import { EvidencePage } from "./pages/evidence-page";
import { ImpactPage } from "./pages/impact-page";
import { LearningPage } from "./pages/learning-page";
import { SimulatorPage } from "./pages/simulator-page";
import { TrustPage } from "./pages/trust-page";
import { DemoPage } from "./pages/demo-page";
import { StatusPage } from "./pages/status-page";

export default function Workspace({ section = "overview" }: { section?: string }) {
  return (
    <AppShell section={section}>
      <Suspense fallback={<div className="py-12 text-center text-[13px] text-[#847a83]">Loading workspace…</div>}>
        <ActiveSection section={section} />
      </Suspense>
    </AppShell>
  );
}

function ActiveSection({ section }: { section: string }) {
  switch (section) {
    case "vault":
      return <VaultPage />;
    case "add-memory":
      return <AddMemoryPage />;
    case "evidence":
      return <EvidencePage />;
    case "impact":
      return <ImpactPage />;
    case "learning":
      return <LearningPage />;
    case "simulator":
      return <SimulatorPage />;
    case "trust":
      return <TrustPage />;
    case "demo":
      return <DemoPage />;
    case "status":
      return <StatusPage />;
    default:
      return <OverviewPage />;
  }
}
