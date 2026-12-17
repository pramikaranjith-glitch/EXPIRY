"use client";

import { useState } from "react";
import Link from "next/link";
import {
  BrainCircuit, Bell, ChevronLeft, CircleGauge, Clock3, FlaskConical, FileText,
  Network, Search, ShieldCheck, TerminalSquare, Vault,
} from "lucide-react";
import { CortexOverview, VaultPage, EvidencePage, AddMemoryPage } from "./pages/core";
import { ImpactPage, LearningPage, SimulatorPage } from "./pages/intelligence";
import { TrustPage, DemoPage, StatusPage } from "./pages/system";

const nav = [
  {name:"Workspace",items:[["overview","Overview",CircleGauge],["vault","Memory Vault",Vault],["evidence","Evidence Centre",FileText]]},
  {name:"Intelligence",items:[["impact","Impact Atlas",Network],["learning","Learning Lab",BrainCircuit],["simulator","Time Simulator",Clock3],["trust","Trust Query",ShieldCheck],["demo","Demo Studio",FlaskConical]]},
  {name:"System",items:[["status","System Status",TerminalSquare]]},
] as const;

const titles:Record<string,string>={overview:"Overview",vault:"Memory Vault",evidence:"Evidence Centre",impact:"Impact Atlas",learning:"Learning Lab",simulator:"Time Simulator",trust:"Trust Query",demo:"Demo Studio",status:"System Status"};

export default function Workspace({section="overview"}:{section?:string}) {
  const [collapsed,setCollapsed]=useState(false);
  return <div className={`cortex-shell ${collapsed?"collapsed":""}`}>
    <aside className="cortex-sidebar">
      <Link className="cortex-brand" href="/"><CortexMark/><div><b>expiry.</b><small>Temporal knowledge intelligence</small></div></Link>
      <nav>{nav.map(group=><div className="nav-group" key={group.name}><div className="nav-heading">{group.name}</div>{group.items.map(([id,label,Icon])=>{const href=id==="overview"?"/":`/${id}`;return <Link className={`nav-link ${section===id?"active":""}`} href={href} key={id} title={label}><Icon size={18}/><span>{label}</span></Link>})}</div>)}</nav>
      <div className="sidebar-health"><i/><div><b>Infrastructure</b><small>Backend status live</small></div></div>
      <button className="collapse-button" onClick={()=>setCollapsed(v=>!v)} aria-label="Collapse sidebar"><ChevronLeft size={15}/></button>
    </aside>
    <div className="cortex-main">
      <header className="cortex-topbar"><div className="breadcrumb"><span>EXPIRY</span><b>/</b>{titles[section]||section}</div><div className="top-actions"><button className="quick-nav"><Search size={15}/>Search memories, decisions, evidence...<kbd>⌘ K</kbd></button><button className="reference-bell" aria-label="Notifications"><Bell size={17}/><i/></button><div className="reference-avatar">P</div></div></header>
      <main className="cortex-content"><Page section={section}/></main>
    </div>
  </div>
}

function Page({section}:{section:string}) {
  switch(section){
    case "add-memory": return <AddMemoryPage/>;
    case "vault": return <VaultPage/>;
    case "evidence": return <EvidencePage/>;
    case "impact": return <ImpactPage/>;
    case "learning": return <LearningPage/>;
    case "simulator": return <SimulatorPage/>;
    case "trust": return <TrustPage/>;
    case "demo": return <DemoPage/>;
    case "status": return <StatusPage/>;
    default:return <CortexOverview/>;
  }
}

function CortexMark(){return <svg viewBox="0 0 42 42" aria-hidden="true"><path d="M21 5 35 13 21 21 7 13Z"/><path d="M7 13v16l14 8 14-8V13M21 21v16"/><path d="M14 9l14 8M28 9l-14 8" opacity=".7"/></svg>}
