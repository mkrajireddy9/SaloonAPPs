import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { request } from "../api";
import { ShellTitle } from "../components/ShellTitle";
import { ServiceEmpty, ServiceFilters } from "./GuestServices";

type Plan = { id:string; name:string; sessionCount:number; validityDays:number; price:number; active:boolean; eligibleServices:string[] };
type Member = { id:string; guestEmail:string; status:string; expiresAt:string; remainingSessions:number; totalSessions:number; plan:Plan|null };

export function Memberships() {
  const [data,setData]=useState<{members:Member[];plans:Plan[]}>();
  const [failed,setFailed]=useState(false);
  const [tab,setTab]=useState("Members");
  const [search,setSearch]=useState("");
  useEffect(()=>{
    Promise.all([request<Member[]>("/memberships/admin/members"),request<Plan[]>("/memberships/plans")])
      .then(([members,plans])=>setData({members,plans})).catch(()=>setFailed(true));
  },[]);
  const matches=(value:string)=>value.toLowerCase().includes(search.trim().toLowerCase());
  const members=data?.members.filter(m=>matches([m.guestEmail,m.plan?.name,m.status].join(" "))) ?? [];
  const plans=data?.plans.filter(p=>matches([p.name,...p.eligibleServices].join(" "))) ?? [];
  const showMembers=tab==="Members";
  return <section className="page guest-services">
    <ShellTitle eyebrow="Guest services" title="Memberships" copy="Track sessions, expiry dates and salon plans."/>
    {!data ? <p role="status">{failed?"Could not load memberships. Please refresh the page.":"Loading memberships…"}</p> :
      <div className="panel guest-list">
        <ServiceFilters options={[["Members",data.members.length],["Plans",data.plans.length]]} selected={tab}
          onSelect={name=>{setTab(name);setSearch("")}} search={search} onSearch={setSearch}
          placeholder={showMembers?"Search email, plan or status":"Search plan or service"}/>
        {showMembers ? members.map(m=>
          <article key={m.id}>
            <div><b>{m.guestEmail}</b><small>{m.plan?.name ?? "Membership"} · Expires {new Date(m.expiresAt+"T00:00:00").toLocaleDateString("en-IN",{dateStyle:"medium"})}</small></div>
            <div><b>{m.remainingSessions} of {m.totalSessions} sessions left</b>
              <progress value={m.remainingSessions} max={m.totalSessions} aria-label="Sessions remaining"/></div>
            <span className="halo-operations-tag">{m.status}</span>
          </article>) : plans.map(p=>
          <article key={p.id}>
            <div><b>{p.name}</b><small>{p.eligibleServices.join(", ")||"All services"}</small></div>
            <div><b>₹{p.price.toLocaleString("en-IN")}</b><small>{p.sessionCount} sessions · {p.validityDays} days</small></div>
            <span className="halo-operations-tag">{p.active?"Active":"Inactive"}</span>
          </article>)}
        {!(showMembers?members:plans).length && <ServiceEmpty icon={<BadgeCheck/>} title={search?"No matches":showMembers?"No members yet":"No plans yet"}>
          {search?"Try a different search.":showMembers?"Guests will appear here when they join a plan.":"Your salon’s membership plans will appear here."}
        </ServiceEmpty>}
      </div>}
  </section>
}
