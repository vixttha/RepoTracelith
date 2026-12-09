// Personal portfolio capability service. Host supplies authority and reads; no writes.
import { createHash, randomUUID } from "node:crypto";
import { validate, append, project } from "../memory/core.ts";
import { stageRefresh } from "../discovery/refresh.ts";
import type { Transport } from "../discovery/github.ts";
import { buildMap, suggestMemberships } from "../mapping/core.ts";
type Target={installationId:string;repository:string;ref:string};
type Grant={target:Target;read:boolean;stage:boolean;sourceRead:boolean;reference:string;scope:string[]};
type Readback={repository:string;ref:string;revision:string;memory:unknown;grant:Grant};
export type Host={read:(target:Target)=>Promise<Readback>;transport?:Transport};
type Endpoint={kind:"repository"|"project";id:string};
type Pending={target:Target;base_revision:string;base_digest:string;next_digest:string;kind:"refresh"|"priority";record_id:string;next:unknown};
const sha=/^[0-9a-f]{40}$/;
const rid=/^github\.com:[1-9][0-9]{0,19}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const lane=["Head","Worker","Validate","Internal Auditor","Head"] as const;
const key=(e:Endpoint)=>e.kind+":"+e.id;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
function canon(v:any):any{if(Array.isArray(v))return v.map(canon);if(v&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])]));return v;}
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(canon(v))).digest("hex");
const same=(a:unknown,b:unknown)=>digest(a)===digest(b);
const validTarget=(t:Target)=>!!t&&uuid.test(t.installationId)&&rid.test(t.repository)&&typeof t.ref==="string"&&t.ref.startsWith("refs/heads/");
function clock(at:string){if(typeof at!=="string"||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)throw Error("invalid clock");}
function binding(t:Target,m:any){return m.installation.id===t.installationId&&m.installation.repository===t.repository&&m.installation.ref===t.ref&&m.installation.visibility==="private";}
export async function readBoundInstallation(host:Host,target:Target){
  let r:Readback;
  try{r=await host.read(structuredClone(target));}catch{throw Error("host read unavailable");}
  if(!r||r.repository!==target.repository||r.ref!==target.ref||!sha.test(r.revision))throw Error("target or revision mismatch");
  validate(r.memory);
  if(!binding(target,r.memory))throw Error("installation mismatch");
  const g=r.grant;
  if(!g||!same(g.target,target)||g.read!==true||typeof g.stage!=="boolean"||typeof g.sourceRead!=="boolean"||typeof g.reference!=="string"||!g.reference.trim()||!Array.isArray(g.scope)||new Set(g.scope).size!==g.scope.length||g.scope.some(x=>!r.memory.scope.repositories.includes(x)))throw Error("host grant denied");
  if(!same([...g.scope].sort(),[...r.memory.scope.repositories].sort()))throw Error("full private read scope required");
  return {memory:structuredClone(r.memory),revision:r.revision,grant:structuredClone(g)};
}
function capabilities(g:Grant,host:Host,lifecycle:string){
  const available=["initialized","active"].includes(lifecycle);
  const stage=available&&g.stage===true;
  return {inspect:{available:true,effect:"read private installation"},advise:{available:true,effect:"read only"},map:{available:true,effect:"read only"},suggest:{available:true,effect:"read only"},refresh:{available:stage&&g.sourceRead===true&&typeof host.transport==="function",effect:"source read; private staging only",fallback:"Read existing records; authorized host may collect metadata separately."},priority:{available:stage,effect:"private staging only",fallback:"Keep recommendation separate until owner-authorized staging is available."},persist:{available:false,effect:"none",fallback:"Authorized host must commit and read back separately."}};
}
function recommendations(view:any, graph:any){
  const out:any[]=[];
  const push=(kind:string,subject:string,reason:string,evidence:any[],uncertainty:string)=>out.push({kind,subject,reason,evidence,uncertainty,status:"suggestion"});
  const obs=(o:any)=>({id:o.id,kind:"observation",source:o.source,at:o.observed_at,stale:o.stale,completeness:o.completeness});
  for(const g of view.observed){
    if(g.conflict)push("reconcile_observations",g.key,"Conflicting current observations require review.",g.records.map(obs),"Unresolved source disagreement.");
    else if(g.records.some((o:any)=>o.stale))push("refresh_evidence",g.key,"Current observation is stale.",g.records.filter((o:any)=>o.stale).map(obs),"Current provider state unknown.");
  }
  for(const g of view.owner){
    if(g.conflict)push("reconcile_owner_decisions",g.key,"Conflicting accepted owner decisions require explicit reconciliation.",g.records.map((d:any)=>({id:d.id,kind:"decision",at:d.at,stale:d.stale})),"No owner preference selected.");
  }
  for(const n of graph.nodes.filter((n:any)=>n.kind==="repository"&&n.coverage==="unknown")){
    const ops=view.coverage.filter((o:any)=>o.scope.includes(n.record_id)).sort((a:any,b:any)=>cmp(b.at,a.at)||cmp(b.id,a.id));
    if(ops[0])push("review_access",n.id,"Latest receipt marks repository access unknown.",[{id:ops[0].id,kind:"operation",at:ops[0].at,outcome:ops[0].outcome}],"Missing access does not mean deletion.");
  }
  for(const e of graph.edges.filter((e:any)=>e.status==="proposed"&&e.proposal_resolution==="unresolved")){
    const evidence=e.evidence.map((o:any)=>({id:o.id,kind:"observation",source:o.source,at:o.observed_at,stale:o.stale,completeness:o.completeness}));
    push("review_relationship",e.id,"Unresolved relationship proposal.",evidence,evidence.length?"Relationship remains unverified.":"Speculative: no source evidence.");
  }
  return out.sort((a,b)=>cmp(a.kind+":"+a.subject,b.kind+":"+b.subject));
}
function envelope(target:Target,revision:string,base:unknown,next:unknown,kind:Pending["kind"],id:string):Pending {
  return {target:structuredClone(target),base_revision:revision,base_digest:digest(base),next_digest:digest(next),kind,record_id:id,next:structuredClone(next)};
}
function reconcile(p:Pending,target:Target,r:Awaited<ReturnType<typeof read>>){
  if(!p||!same(p.target,target)||!sha.test(p.base_revision)||!uuid.test(p.record_id)||!["refresh","priority"].includes(p.kind))return "conflict";
  try{validate(p.next);}catch{return "conflict";}
  if(!binding(target,p.next)||digest(p.next)!==p.next_digest)return "conflict";
  const rows=p.kind==="refresh"?p.next.operations:p.next.decisions;
  const found=rows.find(x=>x.id===p.record_id);
  if(!found||(p.kind==="priority"&&(found.field!=="priority"||found.status!=="accepted"||found.actor!=="owner"))||(p.kind==="refresh"&&found.base_revision!==p.base_revision))return "conflict";
  if(r.revision===p.base_revision){
    if(digest(r.memory)!==p.base_digest)return "conflict";
    const prior=p.kind==="refresh"?r.memory.operations:r.memory.decisions;
    if(prior.some(x=>x.id===p.record_id))return "conflict";
    return "not_applied";
  }
  return digest(r.memory)===p.next_digest?"matched_readback":"conflict";
}
export async function openSession(host:Host,target:Target,expectedRevision:string,pending?:Pending){
  if(!validTarget(target)||!sha.test(expectedRevision)||!host||typeof host.read!=="function")throw Error("invalid session binding");
  const bound=structuredClone(target);
  const initial=await readBoundInstallation(host,bound);
  if(initial.revision!==expectedRevision)throw Error("stale session revision");
  let revision=initial.revision,baseDigest=digest(initial.memory),busy=false;
  let unresolved=pending?structuredClone(pending):undefined;
  let recovery=unresolved?reconcile(unresolved,bound,initial):"none";
  if(recovery==="matched_readback")unresolved=undefined;
  // Not-applied and conflicting pending operations require explicit caller resolution.
  async function execute<T>(action:string,worker:(r:Awaited<ReturnType<typeof read>>)=>Promise<T>|T){
    if(busy)throw Error("single lane busy");
    busy=true;
    try{
      const r=await readBoundInstallation(host,bound);
      if(r.revision!==revision||digest(r.memory)!==baseDigest)throw Error("stale session; reopen");
      const result=await worker(r);
      return {action,phases:[...lane],source_revision:revision,qualification:"same-agent synthetic capability contract",result:structuredClone(result)};
    }finally{busy=false;}
  }
  function requireStage(r:Awaited<ReturnType<typeof read>>,name:"refresh"|"priority"){
    if(unresolved)throw Error("pending operation requires reconciliation");
    if(!capabilities(r.grant,host,r.memory.installation.lifecycle)[name].available)throw Error("capability unavailable: "+name);
  }
  return {
    context:()=>execute("context",r=>({target:bound,capabilities:capabilities(r.grant,host,r.memory.installation.lifecycle),host_qualification:"unqualified",recovery,pending:unresolved?(recovery==="conflict"?{status:"conflict",details_withheld:true}:{kind:unresolved.kind,record_id:unresolved.record_id,base_revision:unresolved.base_revision}):null,records:{repositories:r.memory.repositories.length,projects:r.memory.projects.length,observations:r.memory.observations.length,decisions:r.memory.decisions.length,operations:r.memory.operations.length}})),
    inspect:(at:string,age:number)=>execute("inspect",r=>project(r.memory,revision,at,age,"private")),
    map:(at:string,age:number)=>execute("map",r=>buildMap(r.memory,revision,at,age,"private")),
    suggest:(at:string,age:number)=>execute("suggest",r=>suggestMemberships(r.memory,revision,at,age,"private")),
    advise:(at:string,age:number)=>execute("advise",r=>{const v=project(r.memory,revision,at,age,"private"),g=buildMap(r.memory,revision,at,age,"private");return {owner_priorities:v.owner.filter((x:any)=>x.key.endsWith(":priority")),recommendations:recommendations(v,g),basis:"Private canonical records only; no independent provider verification."};}),
    refresh:(scope:string[],at:string,maxPages=20)=>{const requested=structuredClone(scope);return execute("refresh",async r=>{
      requireStage(r,"refresh");
      if(!Array.isArray(requested)||requested.some(x=>!r.grant.scope.includes(x)))throw Error("source scope denied");
      const s=await stageRefresh(r.memory,{installationId:bound.installationId,expectedRevision:revision,actualRevision:r.revision,scope:[...requested],at,maxPages},host.transport!);
      const after=await readBoundInstallation(host,bound);
      if(after.revision!==revision||digest(after.memory)!==baseDigest||!capabilities(after.grant,host,after.memory.installation.lifecycle).refresh.available||s.scan.scope.some(x=>!after.grant.scope.includes(x))||!same(after.grant,r.grant))throw Error("refresh authority or revision changed; stage discarded");
      unresolved=envelope(bound,revision,r.memory,s.next,"refresh",s.operation_id);recovery="staged";
      return {pending:unresolved,scan:s.scan,status:"staged_not_persisted"};
    });},
    priority:(request:{subject:Endpoint;value:string;approvalReference:string;at:string;supersedes:string[];decisionId?:string})=>{const input=structuredClone(request);return execute("priority",r=>{
      requireStage(r,"priority");clock(input.at);
      if(typeof input.approvalReference!=="string"||!input.approvalReference.trim()||typeof input.value!=="string"||!input.value.trim())throw Error("explicit owner approval and priority required");
      const previous=r.memory.decisions.filter(d=>d.field==="priority"&&d.status==="accepted"&&key(d.subject)===key(input.subject));
      if(previous.some(d=>d.at>=input.at))throw Error("decision clock must advance");
      const replaced=new Set(previous.flatMap(d=>d.supersedes)),current=previous.filter(d=>!replaced.has(d.id)).map(d=>d.id).sort(cmp);
      if(!Array.isArray(input.supersedes)||!same([...input.supersedes].sort(cmp),current))throw Error("explicit priority reconciliation required");
      const d={id:input.decisionId??randomUUID(),subject:input.subject,field:"priority",value:input.value,actor:"owner",status:"accepted",at:input.at,approval_reference:input.approvalReference,rationale:"Explicit owner priority decision",supersedes:current};
      const next=append(r.memory,{decisions:[d]},revision,r.revision);
      unresolved=envelope(bound,revision,r.memory,next,"priority",d.id);recovery="staged";
      return {pending:unresolved,status:"staged_not_persisted"};
    });},
    reconcile:async()=>{
      if(busy)throw Error("single lane busy");
      if(!unresolved)throw Error("no pending operation");
      busy=true;
      try{
        const r=await readBoundInstallation(host,bound);
        recovery=reconcile(unresolved,bound,r);
        if(recovery==="matched_readback"){revision=r.revision;baseDigest=digest(r.memory);unresolved=undefined;}
        return {status:recovery,source_revision:r.revision,phases:[...lane]};
      }finally{busy=false;}
    },
    discardUnapplied:(approvalReference:string)=>execute("discard_unapplied",r=>{
      if(!unresolved||reconcile(unresolved,bound,r)!=="not_applied"||typeof approvalReference!=="string"||!approvalReference.trim())throw Error("explicit unapplied resolution required");
      unresolved=undefined;recovery="discarded_unapplied";return {status:recovery};
    }),
  };
}
