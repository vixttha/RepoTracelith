import { createHash } from "node:crypto";
import { historyView } from "../memory/history.ts";
import type { History } from "../memory/history.ts";
import { createIntelligenceContext } from "../agent/intelligence.ts";
import { validateProjection,RICH_MAX } from "./rich-model.js";
const hash=(s:string)=>createHash("sha256").update(s).digest("hex");
const scrub=(v:any):any=>Array.isArray(v)?v.map(scrub):v&&typeof v==="object"?Object.fromEntries(Object.entries(v).filter(([k])=>!["approval_reference","authority_reference","rationale"].includes(k)).map(([k,x])=>[k,scrub(x)])):v;
const detail=(v:unknown)=>{const s=JSON.stringify(scrub(v),null,2);if(s.length>65536)throw Error("Detail exceeds snapshot limit; narrow source scope in a future export");return s;};
const row=(id:string,title:string,summary:string,status:string,subjects:string[],v:unknown)=>({id,title,summary,status,subjects:[...new Set(subjects)],detail:detail(v)});
export function exportRich(history:History,revision:string,at:string,age:number,destination:"private",pending:"none"|"not_applied"|"conflict"|"unknown"="none"){
  if(destination!=="private")throw Error("private destination required");
  return exportRichContext(history,revision,at,age,pending,createIntelligenceContext(history,revision,at,age,pending));
}
/** Pure private serialization helper; not an authorization entry point. */
export function exportRichContext(history:History,revision:string,at:string,age:number,pending:"none"|"not_applied"|"conflict"|"unknown",context:ReturnType<typeof createIntelligenceContext>){
  const v=context.projection();
  const packet=context.query({kind:"advice",at,maxAgeMs:age,limit:200});
  const scope=history.legacy.scope.repositories as string[],profiles=v.profiles,projects=v.projects;
  const views:Record<string,any[]>={overview:[],projects:[],repositories:[],development:[],timeline:[],relationships:[],advice:[],coverage:[]};
  const names=new Map(v.graph.nodes.map(n=>[n.id,n.label]));
  for(const p of profiles){
    const unknown=p.resources.filter((r:any)=>r.coverage.some((c:any)=>c.status!=="complete")).length;
    const conflict=p.resources.some((r:any)=>r.conflict),stale=p.resources.some((r:any)=>r.stale);
    views.repositories.push(row(p.repository,p.label,unknown+" resources incomplete · "+(p.registered?"registered":"not registered"),conflict?"conflict":unknown?"incomplete":stale?"stale":"observed",[p.repository],{owner:p.owner,development:p.development,resources:p.resources.map((r:any)=>({kind:r.kind,coverage:r.coverage,last_complete:r.last_complete,last_complete_receipts:r.last_complete_receipts,latest_attempt:r.latest_attempt,current_count:r.current.length,partial_count:r.partial.length,conflict:r.conflict,stale:r.stale}))}));
    for(const r of p.resources){
      views.coverage.push(row(p.repository+":"+r.kind,p.label+" / "+r.kind,"Last complete: "+(r.last_complete??"unknown")+" · Latest attempt: "+(r.latest_attempt??"unknown")+(r.stale?" · Stale evidence":""),r.conflict?"conflict":r.coverage.some((c:any)=>c.status!=="complete")?"incomplete":r.stale?"stale":"complete",[p.repository],{latest_attempt:r.latest_attempt,coverage:r.coverage,last_complete:r.last_complete,last_complete_receipts:r.last_complete_receipts,stale:r.stale,conflict:r.conflict}));
      for(const [category,records] of [["current",r.current],["partial",r.partial]] as const)for(const e of records){
        const status=r.conflict?"conflict":category==="partial"?"partial":e.stale?"stale":"observed";
        const label=e.kind==="release"?(e.data.draft?"draft":e.data.prerelease?"prerelease":"published release"):e.kind;
        const target=["branch","tag","release","issue","pull"].includes(e.kind)?"development":"repositories";
        views[target].push(row(e.evidence.id+":"+category,p.label+" / "+e.key,label+" · "+e.evidence.observed_at,status,[p.repository],e));
      }
    }
  }
  for(const e of v.timeline.filter(e=>e.kind==="development")){const d=e.record;views.development.push(row("recorded:"+d.id,"Recorded "+d.kind+" / "+(d.version??d.ref??d.id),d.status+" · "+d.at+" · "+d.actor,d.status,[d.subject.id],{...d,source:d.source??null}));}
  for(const p of projects)views.projects.push(row(p.id,p.title,p.confirmed_members.length+" confirmed members · "+p.proposals.length+" proposals",p.proposals.length?"proposed":"recorded",[p.id,...p.confirmed_members],p));
  for(const e of v.graph.edges)views.relationships.push(row(e.id,(names.get(e.source)??e.source)+" → "+(names.get(e.target)??e.target),e.kind+" · "+e.label,e.status,[e.source.slice(e.source.indexOf(":")+1),e.target.slice(e.target.indexOf(":")+1)],e));
  for(const e of v.dependencies)views.relationships.push(row(hash(JSON.stringify(e)),e.source+" → "+e.target,e.reason,"proposed",[e.source,e.target],e));
  for(const [i,e] of v.timeline.entries()){const r=e.record,subjects=e.kind==="evidence"?[r.repository]:r.subject?[r.subject.id]:e.kind==="operations"?r.scope:[];views.timeline.push(row("event:"+i,e.kind==="evidence"?r.kind+" / "+r.key:e.kind,e.at+(e.ingested_at?" · ingested "+e.ingested_at:""),"recorded",subjects,e));}
  views.timeline.reverse();
  for(const x of packet.result.owner_priorities.items)views.advice.push(row("priority:"+x.id,names.get("repository:"+x.id)??names.get("project:"+x.id)??x.id,"Owner priority (not an agent recommendation)",x.priority?.conflict?"conflict":"owner decision",[x.id],x.priority));
  for(const [i,a] of packet.result.suggestions.items.entries())views.advice.push(row("advice:"+i,a.kind.replaceAll("_"," "),a.reason,"suggestion",a.subject==="installation"?[]:[a.subject],a));
  views.overview.push(...views.timeline.slice(0,10).map(r=>({...r,id:"latest:"+r.id})),...views.advice.filter(r=>r.status==="suggestion").slice(0,5).map(r=>({...r,id:"focus:"+r.id})));
  const metrics=[{label:"Authorized repositories",value:scope.length},{label:"Recorded projects",value:projects.length},{label:"Incomplete resources",value:views.coverage.filter(r=>r.status==="incomplete").length},{label:"Conflicting resources",value:views.coverage.filter(r=>r.status==="conflict").length}];
  const payload={installation_id:v.installation_id,source_revision:revision,generated_at:at,max_age_ms:age,pending,scope,views,graph:{nodes:v.graph.nodes.map(n=>({id:n.id,label:n.label,kind:n.kind})),edges:v.graph.edges.map(e=>({id:e.id,source:e.source,target:e.target,status:e.status,kind:e.kind}))},metrics,limitations:[...v.limitations.filter(x=>!x.startsWith("Old viewer")),"Private classification and revision are declarations, not authentication.","Overview shows up to 10 recent events and 5 suggestions.","Advice export: "+packet.result.suggestions.items.length+" of "+packet.result.suggestions.total+" suggestions; "+packet.result.owner_priorities.items.length+" of "+packet.result.owner_priorities.total+" priorities."]};
  // Repository resource rows share subjects but have evidence IDs, not repository IDs.
  validateProjection(payload);
  const projection=JSON.stringify(payload),json=JSON.stringify({format:2,classification:"private",sha256:hash(projection),projection});
  if(Buffer.byteLength(json)>RICH_MAX)throw Error("Rich snapshot exceeds 8 MiB; no history discarded");
  return {revision,classification:"private",json,sha256:hash(json)};
}
