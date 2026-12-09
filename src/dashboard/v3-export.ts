import {createHash} from "node:crypto";
import {exportRichContext} from "./export.ts";
import {validateV3} from "./v3-model.js";
import {historyView} from "../memory/history.ts";
import type {History} from "../memory/history.ts";
import {createIntelligenceContext} from "../agent/intelligence.ts";
import {advancedView,advancedResult} from "../memory/advanced.ts";
import {time} from "../intelligence/collector.ts";
import {healthFromProjection} from "../synchronization/core.ts";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const unique=<T>(a:T[])=>[...new Set(a)];
const scrub=(v:any):any=>Array.isArray(v)?v.map(scrub):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).filter(([k])=>!["approval_reference","authority_reference","v1_json"].includes(k)).map(([k,x])=>[k,scrub(x)])):v;
const make=(id:string,title:string,summary:string,status:string,subjects:string[],value:any,kind:string,at:string|null=null,links:string[]=[])=>({id,title,summary,status,subjects:unique(subjects),detail:JSON.stringify(scrub(value),null,2),kind,at,links:unique(links)});
type Pending="none"|"not_applied"|"conflict"|"unknown";
export function exportDashboard(h:History,revision:string,at:string,age:number,destination:"private",since:string,pending:Pending="none"){
 if(destination!=="private"||!time(since)||!time(at)||since>at)throw Error("invalid private dashboard window");
 const context=createIntelligenceContext(h,revision,at,age,pending),v=context.projection();
 if(v.profiles.length+v.projects.length>200)throw Error("Dashboard 2.0 supports up to 200 subjects per export; use format 2 for larger portfolios");
 const base=JSON.parse(JSON.parse(exportRichContext(h,revision,at,age,pending,context).json).projection);
 const members=v.projects.map(p=>({project:p.id,repositories:unique<string>(p.confirmed_members)}));
 const query=(kind:any,extra:any={})=>context.query({kind,at,maxAgeMs:age,limit:200,...extra}).result;
 const a=query("activity",{since}),ac=query("accomplishments",{since}),focus=query("focus");
 const labels=new Map<string,string>([...v.profiles.map(p=>[p.repository,p.label] as [string,string]),...v.projects.map(p=>[p.id,p.title] as [string,string])]);
 const ids=new Set(labels.keys()),memory=advancedView(h,ids,at),groups=new Map(memory.groups.flatMap(g=>g.records.map(r=>[r.id,g] as const))),superseded=new Set(memory.superseded.map(r=>r.id));
 const views:any={activity:[],comparison:[],memory:[],continuity:[]};
 for(const r of memory.rows){
  const status=superseded.has(r.id)?"superseded":groups.get(r.id)?.conflict?"conflict":r.status;
  const links=[...r.related,...r.supersedes,...(r.source.kind==="record"||r.source.kind==="evidence"?[r.source.reference]:[]),...((r.detail as any).completed??[]),...((r.detail as any).remaining??[]),...((r.detail as any).work_id?[(r.detail as any).work_id]:[]),...((r.detail as any).checkpoint_id?[(r.detail as any).checkpoint_id]:[])];
  const row=make(r.id,r.title,r.kind+" · "+r.status+" · recorded "+r.recorded_at,status,[r.subject.id],r,r.kind,r.recorded_at,links);views.memory.push(row);
 }
 for(const e of a.events.items)views.activity.push(make(e.id,(labels.get(e.subject)??e.subject)+" / "+e.kind.replaceAll("_"," "),e.clock+" clock · "+e.at,e.kind,[e.subject],e,e.clock,e.at,[...e.record_ids,...e.before.map(x=>x.id),...e.after.map(x=>x.id),...e.receipts]));
 for(const g of a.uncertain_collections.items)if(g.observed_at>since&&g.observed_at<=at)views.activity.push(make("gap:"+hash(JSON.stringify(g)),(labels.get(g.subject)??g.subject)+" / "+g.resource,g.status+" · "+g.observed_at,"uncertain",[g.subject],g,"uncertainty",g.observed_at,g.receipts??[]));
 // A disputed provider event may have a later/earlier observation than its event window.
 // Uncertainty outside the observation window is retained as a limitation, not charted.
 // Timeline uses stable advanced record IDs and retains occurrence/recorded clocks.
 for(const r of memory.rows)base.views.timeline.push({id:"memory:"+r.id,title:r.kind+" / "+r.title,summary:r.occurred_at+" · recorded "+r.recorded_at,status:superseded.has(r.id)?"superseded":groups.get(r.id)?.conflict?"conflict":r.status,subjects:[r.subject.id],detail:JSON.stringify(scrub(r),null,2)});
 const timelineClock=(r:any)=>{const x=JSON.parse(r.detail);return x.recorded_at??x.ingested_at??x.at??"";};
 const timelineClocks=new Map(base.views.timeline.map(r=>[r.id,timelineClock(r)]));
 base.views.timeline.sort((a,b)=>String(timelineClocks.get(b.id)).localeCompare(String(timelineClocks.get(a.id)))||a.id.localeCompare(b.id));
 const comparison:any[]=[];
 const syncHealth=new Map(healthFromProjection(v).map(r=>[r.repository,r]));
 const workAll=query("work"),continuityAll=query("continuity");const repoWork=new Map(workAll.repositories.items.map(p=>[p.id,p])),continuityById=new Map(continuityAll.subjects.items.map(p=>[p.id,p]));
 const resources=(p:any)=>p.resources.reduce((acc,r)=>{const k=r.conflict?"conflict":r.coverage.some(c=>c.status!=="complete")?"incomplete":r.stale?"stale":"complete";acc[k]++;return acc;},{complete:0,incomplete:0,stale:0,conflict:0});
 // Per-subject engine queries avoid treating a globally truncated list as complete.
 for(const id of ids){
  const p=v.profiles.find(p=>p.repository===id),memberIds=p?[id]:members.find(m=>m.project===id)!.repositories;
  const handoff=advancedResult(h,revision,{kind:"handoff",at,maxAgeMs:age,limit:200},new Set([id,...memberIds]),pending);
  const rows=memberIds.map(id=>repoWork.get(id)).filter(Boolean),known=memberIds.length>0&&rows.length===memberIds.length&&!workAll.repositories.truncated;
  const sum=(key:string)=>known&&rows.every(r=>r.work[key]!==null)?rows.reduce((n,r)=>n+r.work[key],0):null;
  const own=continuityById.get(id);
  const relevant=handoff.checkpoints.items.filter(g=>g.records.items.some(r=>r.subject.id===id));
  const stale=handoff.stale_checkpoints.items.some(g=>g.records.items.some(r=>r.subject.id===id));
  const checkpoint=relevant.some(g=>g.conflict)?"conflict":stale?"stale":relevant.length===1&&handoff.applicable_checkpoints.items.some(g=>g.key===relevant[0].key)?"recorded":relevant.length>1||handoff.checkpoints.truncated?"conflict":relevant.length?"unknown":own?.checkpoint_state??"unknown";
  const cov=memberIds.map(r=>v.profiles.find(p=>p.repository===r)).filter(Boolean).map(resources).reduce((a,b)=>{for(const k of Object.keys(a))a[k]+=b[k];return a;},{complete:0,incomplete:0,stale:0,conflict:0});
  const versions=unique<string>([...v.timeline.filter(e=>e.kind==="development"&&(e.record.subject.id===id||memberIds.includes(e.record.subject.id))&&e.record.version).map(e=>e.record.version),...memory.current.filter(r=>r.kind==="checkpoint"&&(r.subject.id===id||memberIds.includes(r.subject.id))).map(r=>String(r.detail.version))]).sort();
  if(versions.length>200)throw Error("dashboard version list exceeds bound; narrow source scope");
  const c={id,label:labels.get(id)!,open_issues:sum("open_issues"),open_pulls:sum("open_pulls"),active_blockers:h.schema_version===3?handoff.active_blockers.total:null,checkpoint,coverage:cov,versions};comparison.push(c);
  views.comparison.push(make(id,c.label,"Recorded versions: "+(versions.join(", ")||"unknown").slice(0,1500),cov.conflict?"conflict":cov.incomplete?"incomplete":cov.stale?"stale":"recorded",[id],c,"comparison"));
  const s=handoff.next_action,actionSubject=s===null?null:handoff.applicable_checkpoints.items[0]?.records.items[0]?.subject.id??null,detail={subject:id,legacy_checkpoint:own?.checkpoint??null,checkpoint_state:checkpoint,next_action_subject:actionSubject,advanced_memory_available:handoff.available,applicable_checkpoints:handoff.applicable_checkpoints,stale_checkpoints:handoff.stale_checkpoints,stale_handoffs:handoff.stale_handoffs,active_blockers:handoff.active_blockers,work:handoff.work,unfinished:own?.unfinished??null,decisions:handoff.decisions,approvals:handoff.approvals,next_action:s,continuation_authority:false,pending,synchronization:{scheduler:"not_attested",repositories:memberIds.slice(0,10).map(r=>syncHealth.get(r)).filter(Boolean).map(r=>({repository:r!.repository,resources:r!.resources.map(x=>({...x,receipt_count:x.receipts.length,receipts:x.receipts.slice(0,1)}))})),total:memberIds.length,truncated:memberIds.length>10},reference_limit:"First 1000 distinct record references available as links; inspect memory library for remaining records."};
  // Full group detail can exceed row budget; expose bounded IDs and totals rather than duplicate memory bodies.
  const refs=(x:any)=>({total:x.total,truncated:x.truncated,groups:x.items.map(g=>({key:g.key,conflict:g.conflict,records:{total:g.records.total,truncated:g.records.truncated,ids:g.records.items.map(r=>r.id)}}))});
  const links:string[]=[];for(const k of ["applicable_checkpoints","stale_checkpoints","stale_handoffs","active_blockers","work","decisions","approvals"]){detail[k]=refs(detail[k]);links.push(...detail[k].groups.flatMap(g=>g.records.ids));}
  // Retain exact recorded next action only if the engine permits it; never execute.
  views.continuity.push(make("subject:"+id,c.label,"Checkpoint: "+checkpoint+" · blockers: "+(c.active_blockers??"unknown")+" · stale handoff groups: "+(handoff.available?handoff.stale_handoffs.total:"unknown"),pending!=="none"?"pending":checkpoint==="conflict"?"conflict":checkpoint==="stale"||handoff.stale_handoffs.total?"stale":c.active_blockers?"blocked":checkpoint,[id],detail,"continuity",null,unique(links).slice(0,1000)));
 }
 for(const row of views.memory.filter(r=>["work","blocker","checkpoint","handoff"].includes(r.kind)))views.continuity.push({...row,id:"memory:"+row.id,links:unique([row.id,...row.links])});
 // Replace the format-2 advice projection with the authoritative focus result, preserving priority rows.
 base.views.advice=base.views.advice.filter(r=>r.status!=="suggestion");
 for(const [i,s] of focus.suggestions.items.entries())base.views.advice.push({id:"focus:"+i,title:s.kind.replaceAll("_"," "),summary:s.reason,status:"suggestion",subjects:s.subject==="installation"?[]:[s.subject],detail:JSON.stringify(scrub(s),null,2)});
 base.views.overview=base.views.timeline.slice(0,10).map(r=>({...r,id:"latest:"+r.id}));
 base.views.overview.push(...base.views.advice.filter(r=>r.status==="suggestion").slice(0,5).map(r=>({...r,id:"focus:"+r.id})));
 base.metrics.push({label:"Advanced memory records",value:h.schema_version===3?memory.rows.length:null},{label:"Recorded activity events",value:a.events.total},{label:"Explicit blocker groups",value:h.schema_version===3?focus.advanced_memory.active_blockers.total:null});
 const activity_totals=Object.fromEntries(["reported_merges","reported_releases","reported_prereleases","observed_issue_closures","accepted_decisions","recorded_delivered_milestones","recorded_released_milestones"].map(k=>[k,ac.counts[k]]));
 base.limitations=[...base.limitations.filter(s=>!s.startsWith("Advice export:")),"Timeline ordered by ingestion or recorded clock where available, otherwise declared event clock. Inferred dependency suggestions are list-only.","Focus export: "+focus.suggestions.items.length+" of "+focus.suggestions.total+" suggestions.","Activity and charts reflect exported recorded evidence, not productivity; date filters cannot recover omitted events.","Current confirmed membership, not historical attribution. Advanced memory text is private; references are not authentication."];
 const payload={base,schema_version:h.schema_version,window:{since,at,event_total:a.events.total,event_exported:a.events.items.length,gap_total:a.uncertain_collections.total,gap_exported:views.activity.filter(r=>r.kind==="uncertainty").length},members,views,activity_totals,focus_total:focus.suggestions.total,comparison,memory_available:h.schema_version===3};
 validateV3(payload);const projection=JSON.stringify(payload),json=JSON.stringify({format:3,classification:"private",sha256:hash(projection),projection});
 if(Buffer.byteLength(json)>8*1024*1024)throw Error("Dashboard snapshot exceeds 8 MiB; no canonical history discarded");
 return {revision,classification:"private",json,sha256:hash(json)};
}
