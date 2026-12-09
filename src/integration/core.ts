// Host-neutral orchestration. Only a bound private installation may be written.
import { createHash } from "node:crypto";
import { openSession,readBoundInstallation } from "../agent/core.ts";
import type { Host } from "../agent/core.ts";
import { validate,append } from "../memory/core.ts";
import { parseSnapshot,MAX_BYTES } from "../dashboard/model.ts";
import { readHistory,validateHistory,appendBatch,appendLegacy,migrateAdvanced,appendAdvanced } from "../memory/history.ts";
import { stageSynchronization,planRefresh,planScheduledRefresh,planAutomation,stageAutomation,synchronizationHealth } from "../synchronization/core.ts";
import type { RefreshRequest,ScheduledRefresh,AutomationPolicy,AutomationTrigger } from "../synchronization/core.ts";
import { queryIntelligence,parsePortableQuery,parseAdoptionRequest,adoptionContext } from "../agent/intelligence.ts";
import type { Query } from "../agent/intelligence.ts";
import { exportRich } from "../dashboard/export.ts";
import {exportDashboard} from "../dashboard/v3-export.ts";
import { stageMetadata } from "./metadata.ts";
import type { MetadataRequest } from "./metadata.ts";
import type {MemoryRecord} from "../memory/advanced.ts";
type Target=Parameters<typeof openSession>[1];
type Session=Awaited<ReturnType<typeof openSession>>;
type LegacyPending=Awaited<ReturnType<Session["priority"]>>["result"]["pending"];
type Pending=LegacyPending|{target:Target;base_revision:string;base_digest:string;next_digest:string;kind:"history_sync"|"history_priority"|"history_metadata"|"history_migrate"|"history_record";record_id:string;next:any;base_raw_sha:string;request?:MetadataRequest; migration_at?:string; record?:MemoryRecord};
type Journal={pending:Pending;candidate:string|null};
type Commit={sha:string;parents:string[];memory:unknown;memory_json?:string;changed_paths:string[]};
export type WritePort={
  // Exclusive per-installation lock, held until callback settles. No unsafe lease expiry.
  exclusive:<T>(target:Target,work:()=>Promise<T>)=>Promise<T>;
  authorize:(target:Target,revision:string,approval:string)=>Promise<boolean>;
  // Must create an immutable single-parent commit changing only state/memory.json.
  prepare:(target:Target,parent:string,memory:unknown)=>Promise<string>;
  inspectCommit:(target:Target,sha:string)=>Promise<Commit>;
  // Atomic expected-head check, non-force, only this ref.
  advance:(target:Target,expected:string,candidate:string)=>Promise<void>;
  // Atomic per-installation journal operations; private durable storage is a host responsibility.
  load:(target:Target)=>Promise<Journal|null>;
  claim:(target:Target,journal:Journal)=>Promise<boolean>;
  replace:(target:Target,expected:Journal,next:Journal)=>Promise<boolean>;
  clear:(target:Target,expected:Journal)=>Promise<boolean>;
};
export type IntegrationHost=Host&{writes?:WritePort};
const sha=/^[0-9a-f]{40}$/;
const canon=(v:any):any=>Array.isArray(v)?v.map(canon):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v;
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(canon(v))).digest("hex");
const same=(a:unknown,b:unknown)=>digest(a)===digest(b);
const richKind=(p:Pending)=>["history_sync","history_priority","history_metadata","history_migrate","history_record"].includes(p.kind);
const isHistory=(m:any)=>m?.schema_version===2||m?.schema_version===3;
const hashRaw=(s:string)=>createHash("sha256").update(s).digest("hex");
const legacyOf=(m:any)=>isHistory(m)?m.legacy:m;
function exactHistory(m:any,raw?:string){if(typeof raw!=="string"||!same(JSON.parse(raw),m))throw Error("exact canonical bytes required");return readHistory(raw);}
const fields=["repositories","projects","relationships","observations","decisions","development","operations"] as const;
function checkDelta(base:any,p:Pending,target:Target,rev:string,raw?:string){
  if(richKind(p)){
    const rich=p as Extract<Pending,{base_raw_sha:string}>;
    const h=exactHistory(base,raw);validateHistory(rich.next);
    if(!same(rich.target,target)||rich.base_revision!==rev||rich.base_digest!==digest(base)||rich.next_digest!==digest(rich.next)||rich.base_raw_sha!==hashRaw(raw!))throw Error("history binding mismatch");
    let next;
    if(rich.kind==="history_migrate"){
      if(h.schema_version===3||!rich.migration_at||rich.record_id!==rev)throw Error("invalid migration effect");
      next=migrateAdvanced(raw!,rev,rev,rich.migration_at);
    }else if(rich.kind==="history_record"){
      if(!rich.record||rich.record.id!==rich.record_id||h.schema_version!==3||h.records.some(r=>r.id===rich.record_id))throw Error("invalid memory record effect");
      next=appendAdvanced(h,rich.record,rev,rev);
    }else if(rich.kind==="history_sync"){
      const item=rich.next.batches.at(-1);if(!item||item.batch.id!==rich.record_id||h.batches.some(x=>x.batch.id===rich.record_id))throw Error("invalid batch effect");
      next=appendBatch(h,item.batch,rev,rev,item.ingested_at);
    }else if(rich.kind==="history_metadata"){
      if(!rich.request)throw Error("missing metadata request");
      const staged=stageMetadata(h,rev,rich.request);
      if(staged.recordId!==rich.record_id)throw Error("metadata record mismatch");
      next=staged.next;
    }else{
      if(!isHistory(base))throw Error("history priority requires rich memory");
      const d=rich.next.legacy.decisions.at(-1);
      const lp={target,base_revision:rev,base_digest:digest(h.legacy),next_digest:digest(rich.next.legacy),kind:"priority",record_id:rich.record_id,next:rich.next.legacy} as LegacyPending;
      checkDelta(h.legacy,lp,target,rev);next=appendLegacy(h,{decisions:[d]},rev,rev);
    }
    if(!same(next,rich.next))throw Error("non-append history effect");return;
  }
  validate(base);validate(p.next);
  if(!same(p.target,target)||p.base_revision!==rev||p.base_digest!==digest(base)||p.next_digest!==digest(p.next)||!same(base.installation,p.next.installation)||!same(base.scope,p.next.scope))throw Error("pending binding mismatch");
  const adds:any={};
  for(const k of fields){
    if(!same(base[k],p.next[k].slice(0,base[k].length)))throw Error("non-append change");
    adds[k]=p.next[k].slice(base[k].length);
  }
  if(!same(append(base,adds,rev,rev),p.next))throw Error("invalid append");
  if(p.kind==="priority"){
    if(fields.some(k=>k!=="decisions"&&adds[k].length)||adds.decisions.length!==1||adds.decisions[0].id!==p.record_id||adds.decisions[0].field!=="priority"||adds.decisions[0].actor!=="owner"||adds.decisions[0].status!=="accepted")throw Error("invalid priority effect");
  }else if(p.kind==="refresh"){
    if(fields.some(k=>!["repositories","observations","operations"].includes(k)&&adds[k].length)||adds.operations.length!==1||adds.operations[0].id!==p.record_id||adds.operations[0].base_revision!==rev||adds.observations.some((x:any)=>x.scan!==p.record_id))throw Error("invalid refresh effect");
  }else throw Error("unknown pending effect");
}
function validJournal(j:Journal,target:Target){
  if(!j||!j.pending||!same(j.pending.target,target)||!sha.test(j.pending.base_revision)||!["refresh","priority","history_sync","history_priority","history_metadata","history_migrate","history_record"].includes(j.pending.kind)||!/^[0-9a-f]{64}$/.test(j.pending.base_digest)||!/^([0-9a-f]{64})$/.test(j.pending.next_digest)||!(j.candidate===null||sha.test(j.candidate)))return false;
  try{if(richKind(j.pending)){validateHistory(j.pending.next);if(!/^[0-9a-f]{64}$/.test((j.pending as any).base_raw_sha))return false;}else validate(j.pending.next);const m=legacyOf(j.pending.next);return m.installation.id===target.installationId&&m.installation.repository===target.repository&&m.installation.ref===target.ref&&digest(j.pending.next)===j.pending.next_digest;}catch{return false;}
}
export async function openPortfolio(host:IntegrationHost,target:Target){
  const bound=structuredClone(target);
  const port=host.writes;
  let busy=false;
  async function lane<T>(fn:()=>Promise<T>){if(busy)throw Error("integration lane busy");busy=true;try{return await (port?port.exclusive(structuredClone(bound),fn):fn());}finally{busy=false;}}
  async function load(){return port?await port.load(structuredClone(bound)):null;}
  async function capture(expected?:string){
    const actual=await host.read(structuredClone(bound));const raw=(actual as any).memory_json;
    const m=actual.memory as any;
    if(isHistory(m)){validateHistory(m);exactHistory(m,raw);}
    else validate(m);
    if(raw!==undefined&&!same(JSON.parse(raw),m))throw Error("canonical bytes mismatch");
    const verified=await readBoundInstallation({read:async()=>({...actual,memory:legacyOf(m)})},bound);
    const r={...verified,memory:structuredClone(m),memory_json:raw as string|undefined};
    if(isHistory(m)&&!same([...r.grant.scope].sort(),[...m.legacy.scope.repositories].sort()))throw Error("full private read scope required");
    if(expected!==undefined&&r.revision!==expected)throw Error("stale expected revision");
    return r;
  }
  const initial=await capture();
  const legacyHost:Host={...host,read:async target=>{const r=await capture();return {repository:target.repository,ref:target.ref,revision:r.revision,memory:legacyOf(r.memory),grant:r.grant};}};
  if(!isHistory(initial.memory))await openSession(legacyHost,bound,initial.revision);
  async function session(){const r=await capture();return openSession(legacyHost,bound,r.revision);}
  function requireFull(r:Awaited<ReturnType<typeof capture>>){if(!same([...r.grant.scope].sort(),[...legacyOf(r.memory).scope.repositories].sort()))throw Error("full private read scope required");}
  function history(r:Awaited<ReturnType<typeof capture>>){requireFull(r);return exactHistory(r.memory,r.memory_json);}
  function pendingFor(r:Awaited<ReturnType<typeof capture>>,next:any,kind:"history_sync"|"history_priority",record_id:string):Pending{return {target:bound,base_revision:r.revision,base_digest:digest(r.memory),next_digest:digest(next),kind,record_id,next,base_raw_sha:hashRaw(r.memory_json!)};}
  async function recover(){
    const r=await capture(),j=await load();
    if(!port)return {status:"unknown",revision:r.revision};
    if(!j)return {status:"none",revision:r.revision};
    if(!validJournal(j,bound))return {status:"conflict",revision:r.revision};
    const p=j.pending;
    if(r.revision===p.base_revision&&digest(r.memory)===p.base_digest){
      try{checkDelta(r.memory,p,bound,r.revision,r.memory_json);}catch{return {status:"conflict",revision:r.revision};}
      return {status:"not_applied",revision:r.revision};
    }
    if(j.candidate&&r.revision===j.candidate&&digest(r.memory)===p.next_digest){
      const c=await port!.inspectCommit(bound,j.candidate);
      if(c.sha===j.candidate&&same(c.parents,[p.base_revision])&&same(c.changed_paths,["state/memory.json"])&&same(c.memory,p.next)&&(!richKind(p)||(typeof c.memory_json==="string"&&c.memory_json===r.memory_json&&same(JSON.parse(c.memory_json),p.next)))){
        const parent=await port!.inspectCommit(bound,p.base_revision);
        try{if(parent.sha!==p.base_revision)throw Error("parent mismatch");checkDelta(parent.memory,p,bound,p.base_revision,parent.memory_json);}catch{return {status:"conflict",revision:r.revision};}
        if(await port!.clear(bound,j))return {status:"committed",revision:r.revision,record_id:p.record_id};
      }
    }
    return {status:"conflict",revision:r.revision};
  }
  async function apply(expected:string,approval:string,stage:(r:Awaited<ReturnType<typeof capture>>)=>Promise<Pending|null>){
    if(!port)throw Error("persistence unavailable");
    if(typeof approval!=="string"||!approval.trim()||!sha.test(expected))throw Error("explicit write approval and revision required");
    const r=await capture(expected);
    if(!r.grant.stage||!["initialized","active"].includes(legacyOf(r.memory).installation.lifecycle)||!await port.authorize(bound,expected,approval))throw Error("write denied");
    if(await load())throw Error("pending journal requires reconciliation");
    const p=await stage(r);
    if(p)checkDelta(r.memory,p,bound,expected,r.memory_json);
    const after=await capture(expected);
    if(!same(after.memory,r.memory)||after.memory_json!==r.memory_json||!same(after.grant,r.grant)||!await port.authorize(bound,expected,approval))throw Error("authority or base changed");
    if(!p)return {status:"no_change",revision:expected};
    let j:Journal={pending:structuredClone(p),candidate:null};
    if(!await port.claim(bound,j))throw Error("journal occupied");
    // From here, errors retain the journal. No automatic retries or force updates.
    try{
      const candidate=await port.prepare(bound,expected,structuredClone(p.next));
      if(!sha.test(candidate)||candidate===expected)throw Error("invalid candidate");
      const c=await port.inspectCommit(bound,candidate);
      if(c.sha!==candidate||!same(c.parents,[expected])||!same(c.changed_paths,["state/memory.json"])||!same(c.memory,p.next)||(richKind(p)&&(typeof c.memory_json!=="string"||!same(JSON.parse(c.memory_json),p.next))))throw Error("prepared commit mismatch");
      const next={pending:j.pending,candidate};
      if(!await port.replace(bound,j,next))throw Error("journal changed");
      j=next;
      const latest=await capture(expected);
      if(!same(latest.memory,r.memory)||latest.memory_json!==r.memory_json||!same(latest.grant,r.grant)||!await port.authorize(bound,expected,approval))throw Error("authority or base changed");
      await port.advance(bound,expected,candidate);
    }catch{
      // A failed transport may have performed the update. Only exact readback resolves it.
    }
    try{return await recover();}catch{return {status:"unresolved",revision:expected};}
  }
  return {
    context:()=>lane(async()=>{const a=await session();const c=await a.context();return {...c,result:{...c.result,write_port_available:!!port,pending_journal:!!await load()}};}),
    inspect:(at:string,age:number)=>lane(async()=> (await session()).inspect(at,age)),
    advise:(at:string,age:number)=>lane(async()=> (await session()).advise(at,age)),
    map:(at:string,age:number)=>lane(async()=> (await session()).map(at,age)),
    snapshot:(at:string,age:number,destination:"private")=>lane(async()=>{
      if(destination!=="private")throw Error("private destination required");
      if(await load())throw Error("pending journal requires reconciliation");
      const r=await capture();
      const raw={format:1,classification:"private",source_revision:r.revision,generated_at:at,max_age_ms:age,memory:legacyOf(r.memory)};
      const json=JSON.stringify(raw);
      if(new TextEncoder().encode(json).byteLength>MAX_BYTES)throw Error("snapshot size limit");
      parseSnapshot(json);
      return {revision:r.revision,classification:"private",sha256:createHash("sha256").update(json).digest("hex"),json,...(isHistory(r.memory)?{limitations:"legacy-only snapshot; use richSnapshot"}:{})};
    }),
    plan:(request:RefreshRequest)=>{const q=structuredClone(request);return lane(async()=>{const r=await capture();if(!r.grant.sourceRead)throw Error("source scope denied");return planRefresh(history(r),q,r.grant.scope);});},
    automationPlan:(policy:AutomationPolicy,trigger:AutomationTrigger)=>{const p=structuredClone(policy),t=structuredClone(trigger);return lane(async()=>{const r=await capture();if(!r.grant.sourceRead)throw Error("source scope denied");return {classification:"private",revision:r.revision,pending:!port||await load()?"unknown":"none",...planAutomation(history(r),p,t,r.grant.scope)};});},
    synchronizationHealth:(at:string,age:number)=>lane(async()=>{const r=await capture();return {classification:"private",revision:r.revision,pending:!port||await load()?"unknown":"none",scheduler:"not_attested",repositories:synchronizationHealth(history(r),r.revision,at,age)};}),
    automationSync:(expected:string,approval:string,policy:AutomationPolicy,trigger:AutomationTrigger)=>{const p=structuredClone(policy),t=structuredClone(trigger);return lane(async()=>{let staged:Awaited<ReturnType<typeof stageAutomation>>|undefined;const result=await apply(expected,approval,async r=>{if(!r.grant.sourceRead||typeof host.transport!=="function")throw Error("source scope denied");staged=await stageAutomation(history(r),r.revision,p,t,r.grant.scope,(host as any).intelligenceTransport??host.transport);return staged.batch?pendingFor(r,staged.next,"history_sync",staged.batch.id):null;});return {classification:"private",...result,automation:staged?.automation??null,next_at:["committed","no_change"].includes(result.status)?staged?.next_at??null:null,requests:staged?.batch?.requests??0,coverage:result.status==="committed"?staged?.batch?.coverage??[]:[],reused:result.status==="committed"?staged?.reused??[]:[],changes:result.status==="committed"?staged?.changes??[]:[],staged_not_committed:!!staged?.batch&&result.status!=="committed"};});},
    scheduledPlan:(request:ScheduledRefresh)=>{const q=structuredClone(request);return lane(async()=>{const r=await capture();if(!r.grant.sourceRead)throw Error("source scope denied");return {revision:r.revision,pending:!port||await load()?"unknown":"none",...planScheduledRefresh(history(r),q,r.grant.scope)};});},
    scheduledSync:(expected:string,approval:string,request:ScheduledRefresh)=>{const q=structuredClone(request);return lane(async()=>{
      let schedule:ReturnType<typeof planScheduledRefresh>|undefined;
      let staged:Awaited<ReturnType<typeof stageSynchronization>>|undefined;
      const result=await apply(expected,approval,async r=>{
        if(!r.grant.sourceRead||typeof host.transport!=="function")throw Error("source scope denied");
        const h=history(r);schedule=planScheduledRefresh(h,q,r.grant.scope);
        if(!schedule.plan?.selected.length)return null;
        const {startAt,intervalMs,...refresh}=q;
        staged=await stageSynchronization(h,r.revision,{...refresh,scope:schedule.eligible},r.grant.scope,(host as any).intelligenceTransport??host.transport);
        return staged.batch?pendingFor(r,staged.next,"history_sync",staged.batch.id):null;
      });
      return {...result,schedule,changes:result.status==="committed"?staged?.changes??[]:[]};
    });},
    sync:(expected:string,approval:string,request:RefreshRequest)=>{const q=structuredClone(request);return lane(async()=>{
      let staged:Awaited<ReturnType<typeof stageSynchronization>>|undefined;
      const result=await apply(expected,approval,async r=>{
        if(!r.grant.sourceRead||typeof host.transport!=="function")throw Error("source scope denied");
        staged=await stageSynchronization(history(r),r.revision,q,r.grant.scope,(host as any).intelligenceTransport??host.transport);
        return staged.batch?pendingFor(r,staged.next,"history_sync",staged.batch.id):null;
      });
      return {...result,...(staged?{plan:staged.plan,reused:staged.reused,changes:result.status==="committed"?staged.changes:[],staged_not_committed:result.status!=="committed"&&!!staged.batch}:{})};
    });},
    adopt:(input:unknown)=>{const p=parseAdoptionRequest(input);return lane(async()=>{const r=await capture(p.revision),pending=!port||await load()?"unknown":"none";const h=history(r),sourceRead=r.grant.sourceRead&&typeof host.transport==="function";const result=adoptionContext(h,r.revision,p,pending,{runtime:true,sourceRead,stage:r.grant.stage,writePort:!!port,active:["initialized","active"].includes(h.legacy.installation.lifecycle)});const after=await capture(p.revision);if(!same(after.memory,r.memory)||after.memory_json!==r.memory_json||!same(after.grant,r.grant)||(!port||await load()?"unknown":"none")!==pending||host.writes!==port||sourceRead!==(after.grant.sourceRead&&typeof host.transport==="function"))throw Error("adoption authority or revision changed");return result;});},
    portableQuery:(input:unknown)=>{const p=parsePortableQuery(input);return lane(async()=>{const r=await capture(p.revision);return {format:1,classification:"private",host:p.host,host_qualification:"unqualified",packet:queryIntelligence(history(r),r.revision,p.query,!port||await load()?"unknown":"none")};});},
    query:(q:Query)=>{const request=structuredClone(q);return lane(async()=>{const r=await capture();return queryIntelligence(history(r),r.revision,request,!port||await load()?"unknown":"none");});},
    dashboardSnapshot:(at:string,age:number,since:string,destination:"private")=>lane(async()=>{const r=await capture();return exportDashboard(history(r),r.revision,at,age,destination,since,!port||await load()?"unknown":"none");}),
    richSnapshot:(at:string,age:number,destination:"private")=>lane(async()=>{if(await load())throw Error("pending journal requires reconciliation");const r=await capture();return exportRich(history(r),r.revision,at,age,destination,port?"none":"unknown");}),
    refresh:(expected:string,approval:string,scope:string[],at:string,maxPages=20)=>{const requested=structuredClone(scope);return lane(()=>apply(expected,approval,async r=>{if(isHistory(r.memory))throw Error("use sync for rich memory");return (await (await openSession(legacyHost,bound,r.revision)).refresh(requested,at,maxPages)).result.pending;}));},
    priority:(expected:string,approval:string,input:Parameters<Session["priority"]>[0])=>{const request=structuredClone(input);return lane(()=>apply(expected,approval,async r=>{
      const p=(await (await openSession(legacyHost,bound,r.revision)).priority(request)).result.pending;
      if(!isHistory(r.memory))return p;
      const h=history(r),d=p.next.decisions.at(-1);return pendingFor(r,appendLegacy(h,{decisions:[d]},r.revision,r.revision),"history_priority",p.record_id);
    }));},
    metadata:(expected:string,approval:string,input:MetadataRequest)=>{const request=structuredClone(input);return lane(()=>apply(expected,approval,async r=>{
      if("approvalReference" in request&&request.approvalReference!==approval)throw Error("metadata approval mismatch");
      const staged=stageMetadata(history(r),r.revision,request);
      return {target:bound,base_revision:r.revision,base_digest:digest(r.memory),next_digest:digest(staged.next),kind:"history_metadata",record_id:staged.recordId,next:staged.next,base_raw_sha:hashRaw(r.memory_json!),request};
    }));},
    migrateMemory:(expected:string,approval:string,at:string)=>lane(()=>apply(expected,approval,async r=>{
      const h=history(r);if(h.schema_version===3)return null;
      const next=migrateAdvanced(r.memory_json!,r.revision,r.revision,at);
      return {target:bound,base_revision:r.revision,base_digest:digest(r.memory),next_digest:digest(next),kind:"history_migrate",record_id:r.revision,next,base_raw_sha:hashRaw(r.memory_json!),migration_at:at};
    })),
    recordMemory:(expected:string,approval:string,input:MemoryRecord)=>{const record=structuredClone(input);return lane(()=>apply(expected,approval,async r=>{
      const h=history(r);
      const next=appendAdvanced(h,record,r.revision,r.revision);
      if(same(h,next))return null;
      return {target:bound,base_revision:r.revision,base_digest:digest(r.memory),next_digest:digest(next),kind:"history_record",record_id:record.id,next,base_raw_sha:hashRaw(r.memory_json!),record};
    }));},
    recover:()=>lane(recover),
    discardUnapplied:(approval:string)=>lane(async()=>{
      if(!port||typeof approval!=="string"||!approval.trim())throw Error("explicit resolution required");
      const j=await load(),r=await capture();
      if(!j||!validJournal(j,bound)||r.revision!==j.pending.base_revision||digest(r.memory)!==j.pending.base_digest)throw Error("not safely discardable");
      checkDelta(r.memory,j.pending,bound,r.revision,r.memory_json);
      if(!await port.authorize(bound,r.revision,approval)||!await port.clear(bound,j))throw Error("discard denied");
      return {status:"discarded_unapplied",revision:r.revision};
    })
  };
}
