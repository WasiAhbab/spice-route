"use client";
import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ShieldCheck,LogOut } from "lucide-react";
import { request,ApiError,type Session } from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { ResourceDialog,type DialogSpec } from "@/features/dashboard/components/resource-dialog";
import { SettingsPanel } from "@/features/dashboard/components/settings-panel";
import type { AdminData,Row } from "@/features/dashboard/types";
type Subscription={id:string;name:string;plan:string;expires_at:string|null;active:boolean};
type Payment={id:string;owner_id:string;plan:string;amount:number;status:string;created_at:string};
export function AdminWorkspace(){
  const router=useRouter(),toast=useToast();
  const [session,setSession]=useState<Session|null>(null);
  const [data,setData]=useState<AdminData|null>(null);
  const [payments,setPayments]=useState<Payment[]>([]);
  const [subscriptions,setSubscriptions]=useState<Subscription[]>([]);
  const [subscriptionPage,setSubscriptionPage]=useState(0);
  const [error,setError]=useState("");
  const [dialog,setDialog]=useState<DialogSpec|null>(null);
  const [section,setSection]=useState<"accounts"|"restaurants"|"subscriptions"|"payments"|"settings">("accounts");
  async function load(){
    const [records,transactions]=await Promise.all([request<AdminData>("/manage/admin"),request<Payment[]>("/billing/admin")]);
    setData(records);setPayments(transactions);
  }
  useEffect(()=>{
    let active=true;
    request<Session>("/auth/me").then(async s=>{
      if(!active)return;
      if(s.role!=="ADMIN"){router.replace("/dashboard");return;}
      setSession(s);
      const [records,transactions]=await Promise.all([request<AdminData>("/manage/admin"),request<Payment[]>("/billing/admin")]);
      if(active){setData(records);setPayments(transactions);}
    }).catch(e=>{if(!active)return;if(e instanceof ApiError&&e.status===401)router.replace("/login");else setError(e instanceof Error?e.message:"Unable to load administration");});
    return ()=>{active=false;};
  },[router]);
  useEffect(()=>{
    if(!session||section!=="subscriptions")return;
    let active=true;
    request<Subscription[]>(`/manage/admin/subscriptions?page=${subscriptionPage}`)
      .then(rows=>{if(active)setSubscriptions(rows);})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:"Unable to load subscriptions");});
    return ()=>{active=false;};
  },[session,section,subscriptionPage]);
  function toggle(row:Row,kind:"restaurants"|"users"){
    setDialog({title:`${row.active?"Suspend":"Activate"} ${row.name}?`,
      description:"Manage platform access without deleting any private restaurant data.",
      submitLabel:row.active?"Suspend":"Activate",destructive:!!row.active,
      submit:async()=>{await request(`/manage/admin/${kind}/${row.id}`,undefined,"PATCH");await load();toast("Platform access updated");}});
  }
  function rename(row:Row,kind:"restaurants"|"users"){
    setDialog({title:`Edit ${row.name}`,description:"Update registration metadata only.",submitLabel:"Save name",
      fields:<label>Name<input name="name" required maxLength={120} defaultValue={row.name}/></label>,
      submit:async data=>{await request(`/manage/admin/${kind}/${row.id}/name`,undefined,"PATCH",{name:data.get("name")});await load();toast("Name updated");}});
  }
  if(!session||!data)return <main className="center">{error?<div role="alert">{error}<button onClick={()=>location.reload()}>Retry</button></div>:"Opening platform administration…"}</main>;
  const rows=section==="accounts"?data.users:section==="restaurants"?data.restaurants:[];
  return <div className="shell"><aside className="sidebar admin-sidebar">
    <Link className="brand" href="/admin"><ShieldCheck/> spice route</Link><p className="eyebrow">PLATFORM ADMINISTRATION</p>
    {(["accounts","restaurants","subscriptions","payments","settings"] as const).map(s=><button key={s} className={`nav ${s===section?"selected":""}`} onClick={()=>setSection(s)}>{s[0].toUpperCase()+s.slice(1)}</button>)}
    <button className="secondary" onClick={async()=>{try{await request("/auth/logout",undefined,"POST");router.replace("/login");}catch(e){toast(e instanceof Error?e.message:"Unable to sign out","error");}}}><LogOut size={16}/> Sign out</button>
    </aside><main className="workspace"><header className="top"><span>Platform administration</span><span className="tag">ADMIN</span></header>
    <div className="content"><h1>Platform oversight</h1><p className="muted">Manage accounts, registered restaurants and sandbox billing. Guest reviews and private restaurant analytics are not exposed.</p>
    <div className="metrics">{[["Owner accounts",data.users.filter(u=>u.role==="OWNER").length],["Restaurants",data.restaurants.length],["Active accounts",data.users.filter(u=>u.active).length],["Recent sandbox payments",payments.filter(p=>p.status==="PAID").length]].map(([name,value])=><section className="panel metric" key={name}><span>{name}</span><strong>{value}</strong></section>)}</div>
    {(section==="accounts"||section==="restaurants")&&<section className="panel"><h3>{section==="accounts"?"Account directory":"Restaurant directory"}</h3>{rows.map(row=><div className="record" key={row.id}><div><strong>{row.name}</strong><small>{row.email} {row.role?` · ${row.role}`:""}</small></div><span className="tag">{row.active?"Active":"Suspended"}</span>
      {row.role!=="ADMIN"&&<div className="directory-actions"><button className="secondary" onClick={()=>rename(row,section==="accounts"?"users":"restaurants")}>Edit</button><button className="secondary" onClick={()=>toggle(row,section==="accounts"?"users":"restaurants")}>{row.active?"Suspend":"Activate"}</button></div>}</div>)}</section>}
    {section==="subscriptions"&&<section className="panel"><h3>Owner subscriptions</h3>
      {error&&<p role="alert">{error}</p>}
      {subscriptions.map(s=><div className="record" key={s.id}><div><strong>{s.name}</strong><small>{s.expires_at&&s.plan!=="FREE"?`Expires ${new Date(s.expires_at).toLocaleDateString()}`:"No paid subscription active"}</small></div><span className="tag">{s.plan}</span></div>)}
      <div className="directory-actions"><button className="secondary" disabled={subscriptionPage===0} onClick={()=>setSubscriptionPage(p=>p-1)}>Previous</button><button className="secondary" disabled={subscriptions.length<50} onClick={()=>setSubscriptionPage(p=>p+1)}>Next</button></div>
    </section>}
    {section==="payments"&&<section className="panel"><h3>Recent sandbox transactions</h3><p className="muted">Test payments only; not platform revenue.</p>{payments.length?payments.map(p=><div className="record" key={p.id}><div><strong>{p.plan} · ৳{p.amount}</strong><small>{p.id}</small></div><span className="tag">{p.status}</span></div>):<p>No transactions.</p>}</section>}
    {section==="settings"&&<SettingsPanel session={session} onProfile={setSession} onSignedOut={()=>router.replace("/login")}/>}
    </div></main>{dialog&&<ResourceDialog spec={dialog} close={()=>setDialog(null)}/>}</div>;
}
