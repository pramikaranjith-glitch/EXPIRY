"use client";
/* eslint-disable react-hooks/set-state-in-effect */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, Status } from "./core";

export function TrustPage(){
 const [q,setQ]=useState("");const [result,setResult]=useState<any>(null);const [error,setError]=useState("");
 async function ask(){setError("");try{setResult(await api<any>("/api/memories/recall",{method:"POST",body:JSON.stringify({query:q,limit:20})}))}catch(e:any){setError(e.message)}}
 return <><PageHeader title="Trust Query" subtitle="Research current, authoritative knowledge."/><div className="query-composer"><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Ask about remembered knowledge…"/><button className="button primary" onClick={ask}>Query</button></div><div className="example-questions">{["Payment API","Store opening hours","Scholarship deadline"].map(x=><button key={x} onClick={()=>setQ(x)}>{x}</button>)}</div>{error&&<div className="error-text">{error}</div>}{result&&<div className="trust-layout"><section className="surface"><div className="section-head"><b>Trusted knowledge</b></div>{result.trusted_memories?.length?result.trusted_memories.map((x:any,i:number)=><blockquote key={i}>{x.text}<small>{x.status} · {x.memory_id}</small></blockquote>):<div className="empty-inline">{result.status==="insufficient_trusted_knowledge"?"Insufficient trusted knowledge":"No trusted results returned."}</div>}</section><section className="surface"><div className="section-head"><b>Rejected or unmatched</b></div>{result.excluded_memories?.map((x:any,i:number)=><div className="rejected-row" key={i}><Status value={x.status}/><div><b>{x.text}</b><small>{x.reason}</small></div></div>)}{result.unmatched_memories?.map((x:any,i:number)=><div className="rejected-row" key={i}><div><b>{x.text}</b><small>{x.reason}</small></div></div>)}</section></div>}</>
}

export function DemoPage(){
 const stages=["Remember","Inspect","Challenge","Detect","Trace impact","Learn","Recall","Simulate"];const [stage,setStage]=useState(0);const [result,setResult]=useState<any>(null);const [error,setError]=useState("");
 async function run(){
  setError("");try{
   if(stage===0)setResult(await api<any>("/api/demo/seed",{method:"POST"}));
   else if(stage===5)setResult(await api<any>("/api/learning/recalculate",{method:"POST",body:JSON.stringify({category:"software apis"})}));
   else if(stage===6)setResult(await api<any>("/api/memories/recall",{method:"POST",body:JSON.stringify({query:"Payment API",limit:20})}));
   else if(stage===7)setResult(await api<any>("/api/simulation",{method:"POST",body:JSON.stringify({future_date:"2027-01-01T00:00:00Z"})}));
   else setResult({stage:stages[stage],note:"Use the Evidence, Impact Atlas, or Memory Vault operation for this stage; no operation was invented.",completed:false});
  }catch(e:any){setError(e.message)}
 }
 return <><PageHeader title="Demo Studio" subtitle="Fictional Payment API story · backend operations are explicit."/><div className="demo-layout"><aside className="demo-stages">{stages.map((x,i)=><button className={stage===i?"active":""} key={x} onClick={()=>setStage(i)}><i>{i+1}</i>{x}</button>)}</aside><section className="surface demo-story"><small>Stage {stage+1} of 8</small><h2>{stages[stage]}</h2><DemoVisual stage={stage}/><p>{demoCopy[stage]}</p><button className="button primary" onClick={run}>Run stage operation</button>{error&&<div className="error-text">{error}</div>}</section><aside className="surface demo-result"><b>Backend result</b>{result?<pre>{JSON.stringify(result,null,2)}</pre>:<div className="empty-inline">No stage operation run.</div>}</aside></div></>
}
const demoCopy=["Seed initial fictional knowledge and inspect its source and validity.","Inspect the memory lifespan and verification schedule.","Challenge the initial knowledge with documented replacement evidence.","Run the deterministic contradiction assessment.","Trace real backend dependency paths and decisions.","Retrieve Hindsight experiences and recalculate the policy.","Reconcile Hindsight recall with PostgreSQL.","Run a read-only projection for a future date."];
function DemoVisual({stage}:{stage:number}){return <svg className="demo-visual" viewBox="0 0 680 260" role="img"><path d="M30 210 C140 60 250 240 360 110 S530 70 650 170" fill="none" stroke="#d8ccc7" strokeWidth="2"/>{[110,220,330,450,580].map((x,i)=><g key={x}><circle cx={x} cy={i%2?150:100+(stage%3)*20} r={i===stage%5?13:8} fill={i===stage%5?"#704453":"#758b79"} stroke="#fff" strokeWidth="3"/><text x={x} y={i%2?188:70+(stage%3)*20} textAnchor="middle">{["Remember","Inspect","Challenge","Detect","Trace"][i%5]}</text></g>)}</svg>}

export function StatusPage(){
 const [health,setHealth]=useState<any>(null);const [error,setError]=useState("");
 async function refresh(){setError("");try{setHealth(await api<any>("/api/health"))}catch(e:any){setError(e.message)}}
 useEffect(()=>{refresh()},[]);
 return <><PageHeader title="System Status" subtitle="Actual local prototype connectivity." actions={<button className="button secondary" onClick={refresh}>Refresh</button>}/>{error&&<div className="error-banner">{error}</div>}<div className="status-grid"><StatusCard title="Backend" value={health?"Reachable":"Unavailable"} detail="FastAPI · port 8000"/><StatusCard title="PostgreSQL" value={health?.database||"Unknown"} detail="Authoritative validity records"/><StatusCard title="Hindsight" value={health?.hindsight?.reachable?"Reachable":"Unavailable"} detail={health?.hindsight?.error||"Recall and experience memory"}/></div></>
}
function StatusCard({title,value,detail}:{title:string;value:string;detail:string}){return <section className="surface status-card"><small>{title}</small><h2>{value}</h2><p>{detail}</p></section>}
