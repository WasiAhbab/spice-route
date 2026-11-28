"use client";
import { useState } from "react";
import { useWorkspace,useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ScopeSelector } from "@/features/dashboard/components/scope-selector";
import { DateRange } from "@/features/dashboard/components/date-range";
import { useDateRange } from "@/features/dashboard/hooks/date-range";
import { AiInsightsPanel } from "@/features/dashboard/components/ai-insights-panel";
import { request } from "@/lib/api";
import type { Report } from "@/features/dashboard/types";

type SavedReport={id:string;createdAt:string;from:string|null;to:string|null;report:Report};
type Latest={reports:SavedReport[]};
export function InsightsWorkspace(){
  const w=useWorkspace(),dates=useDateRange();
  const {from,to}=dates,branch=w.branch;
  const valid=!!(branch&&from&&to&&from<=to);
  const query=valid?new URLSearchParams({branch,from,to}).toString():"";
  const latest=useWorkspaceQuery<Latest>(valid?`/analytics/summary/latest?${query}`:null);
  const history=useWorkspaceQuery<SavedReport[]>(branch?`/analytics/summary/history?branch=${branch}`:null);
  const [selected,setSelected]=useState<{scope:string;id:string}|null>(null);
  const [generated,setGenerated]=useState<{scope:string;report:Report}|null>(null);
  const chosen=selected?.scope===query?history.data?.find(r=>r.id===selected.id):undefined;
  const saved=chosen||latest.data?.reports[0];
  const report=chosen?.report||(generated?.scope===query?generated.report:saved?.report)||null;
  async function generate(){
    if(!valid)return;
    await w.action(async()=>{
      const report=await request<Report>(`/analytics/summary?${query}`,undefined,"POST");
      setSelected(null);setGenerated({scope:query,report});w.invalidate();
    });
  }
  return <><ScopeSelector/><DateRange {...dates}/>
    {saved&&<p className="muted">Saved {new Date(saved.createdAt).toLocaleString("en-BD",{timeZone:"Asia/Dhaka"})} · {saved.from||"Historical range unavailable"} {saved.to?`– ${saved.to}`:""}. Viewing saved reports uses no AI quota.</p>}
    {latest.loading&&!latest.data&&valid?<p>Loading saved report…</p>:null}
    <AiInsightsPanel report={report} busy={w.busy} branch={valid?branch:""} onGenerate={()=>void generate()}/>
    <section className="panel"><h3>Report history</h3>
      {history.error?<p role="alert">{history.error} <button className="secondary" onClick={history.retry}>Retry</button></p>:history.data?.length?history.data.map(r=><div className="record" key={r.id}>
        <div><strong>{new Date(r.createdAt).toLocaleString("en-BD",{timeZone:"Asia/Dhaka"})}</strong><small>{r.from||"Historical range unavailable"} {r.to?`– ${r.to}`:""} · {r.report.commentCount} comments</small></div>
        <button className="secondary" onClick={()=>setSelected({scope:query,id:r.id})}>Open report</button>
      </div>):<p className="muted">No saved reports for this branch yet.</p>}
    </section>
  </>;
}
