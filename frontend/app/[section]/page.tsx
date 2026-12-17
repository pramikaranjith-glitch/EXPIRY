import Workspace from "../workspace";
import { Suspense } from "react";

async function Section({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  return <Workspace section={section} />;
}

export default function SectionPage({ params }: { params: Promise<{ section: string }> }) {
  return <Suspense fallback={<div className="route-loading">Loading EXPIRY…</div>}><Section params={params}/></Suspense>;
}
