"use client";
import { useState } from "react";
import { usePathname,useRouter,useSearchParams } from "next/navigation";
import { Download,MessageSquare } from "lucide-react";
import { useWorkspace,useWorkspaceQuery } from "@/features/dashboard/hooks/workspace-context";
import { ResourceDialog,type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { Pagination } from "@/components/ui/pagination";
import { request,download } from "@/lib/api";
import type { Row } from "@/features/dashboard/types";
import { FeedbackFilters,blankFilters,type Filters } from "./feedback-filters";
import { FeedbackCard } from "./feedback-card";
import { statuses,type FeedbackPage,type FeedbackRow } from "../types";

export function FeedbackWorkspace(){
  const workspace=useWorkspace();
  const router=useRouter(),pathname=usePathname(),params=useSearchParams();
  const [dialog,setDialog]=useState<DialogSpec|null>(null);
  const attention=params.get("attention")==="true";
  const value={...blankFilters};
  (Object.keys(value) as (keyof Filters)[]).forEach(k=>{value[k]=params.get(k)||"";});
  const parsedPage=Number(params.get("page")||0);
  const page=Number.isSafeInteger(parsedPage)&&parsedPage>=0?Math.min(parsedPage,2147483647):0;
  function encode(v:Filters,p:number){
    const query=new URLSearchParams();
    Object.entries(v).forEach(([k,val])=>{if(val)query.set(k,val);});
    if(attention)query.set("attention","true");
    if(p)query.set("page",String(p));
    return query.toString();
  }
  function navigate(v:Filters,p=0){
    const query=encode(v,p);
    router.replace(pathname+(query?`?${query}`:""),{scroll:false});
  }
  const valid=!value.from||!value.to||value.from<=value.to;
  const query=encode(value,page);
  const rows=useWorkspaceQuery<FeedbackPage>(valid?`/analytics/feedback/page?${query}`:null);
  const tables=useWorkspaceQuery<Row[]>(value.branch?`/manage/tables/${value.branch}`:null);
  function review(row:FeedbackRow){
    setDialog({title:"Review guest feedback",description:"Manage follow-up without changing the original guest response.",
      submitLabel:"Save review",fields:<>
        <label>Review status<select name="status" defaultValue={row.review_status}>{Object.entries(statuses).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        <label>Internal note<textarea name="note" rows={5} maxLength={2000} defaultValue={row.internal_note}/></label>
      </>,submit:async data=>{
        await request(`/analytics/feedback/${row.id}/review?branch=${encodeURIComponent(row.branch_id)}`,undefined,"PATCH",
          {status:data.get("status"),note:data.get("note"),version:row.version});
        workspace.invalidate();workspace.toast("Review status saved");
      }});
  }
  return <>
    {attention&&<section className="panel directory-toolbar"><div><strong>Complaint inbox</strong><small>Unresolved one- and two-star feedback across your workspace. Pro and Enterprise only.</small></div><button className="secondary" onClick={()=>router.replace(pathname,{scroll:false})}>All feedback</button></section>}
    <FeedbackFilters value={value} overview={workspace.overview} tables={tables.data||[]} onChange={next=>navigate(next)}/>
    <section className="panel">
      <div className="section-head"><div><h3>Guest responses</h3><p className="muted">Review customer experiences across your workspace.</p></div>
        <button type="button" className="secondary" disabled={!rows.data?.totalElements||!valid} onClick={()=>workspace.action(()=>download(`/analytics/feedback/export?${encode(value,0)}`,"","feedback.csv"))}><Download size={16}/> Export CSV</button>
      </div>
      {!valid?<p role="alert" className="error">From date must not be after To date.</p>:
       rows.error?<p role="alert">{rows.error} <button className="secondary" onClick={rows.retry}>Retry</button></p>:
       rows.loading&&!rows.data?<p>Loading feedback…</p>:
       !rows.data?.content.length?<div className="directory-empty"><MessageSquare size={28}/><strong>No matching responses</strong><p>Try another filter or wait for new guest feedback.</p></div>:
       <>{rows.data.content.map(row=><FeedbackCard key={row.id} row={row} onReview={review}/>)}
       <Pagination page={rows.data.page} pages={rows.data.totalPages} total={rows.data.totalElements} size={rows.data.size} onChange={p=>navigate(value,p)}/></>}
    </section>
    {dialog&&<ResourceDialog spec={dialog} close={()=>setDialog(null)}/>}
  </>;
}
