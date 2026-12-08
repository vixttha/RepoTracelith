// Host-neutral orchestration. Only a bound private installation may be written.
import { createHash } from "node:crypto";
import { openSession,readBoundInstallation } from "../agent/core.ts";
import type { Host } from "../agent/core.ts";
import { validate,append } from "../memory/core.ts";
import { parseSnapshot,MAX_BYTES } from "../dashboard/model.ts";
type Target=Parameters<typeof openSession>[1];
type Session=Awaited<ReturnType<typeof openSession>>;
type Pending=Awaited<ReturnType<Session["priority"]>>["result"]["pending"];
type Journal={pending:Pending;candidate:string|null};
type Commit={sha:string;parents:string[];memory:unknown;changed_paths:string[]};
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
const fields=["repositories","projects","relationships","observations","decisions","development","operations"] as const;
function checkDelta(base:unknown,p:Pending,target:Target,rev:string){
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
  if(!j||!j.pending||!same(j.pending.target,target)||!sha.test(j.pending.base_revision)||!["refresh","priority"].includes(j.pending.kind)||!/^[0-9a-f]{64}$/.test(j.pending.base_digest)||!/^([0-9a-f]{64})$/.test(j.pending.next_digest)||!(j.candidate===null||sha.test(j.candidate)))return false;
  try{validate(j.pending.next);const m=j.pending.next;return m.installation.id===target.installationId&&m.installation.repository===target.repository&&m.installation.ref===target.ref&&digest(m)===j.pending.next_digest;}catch{return false;}
}
export async function openPortfolio(host:IntegrationHost,target:Target){
  const bound=structuredClone(target);
  const initial=await readBoundInstallation(host,bound);
  await openSession(host,bound,initial.revision);
  const port=host.writes;
  let busy=false;
  async function lane<T>(fn:()=>Promise<T>){if(busy)throw Error("integration lane busy");busy=true;try{return await (port?port.exclusive(structuredClone(bound),fn):fn());}finally{busy=false;}}
  async function load(){return port?await port.load(structuredClone(bound)):null;}
  async function capture(expected?:string){
    const r=await readBoundInstallation(host,bound);
    if(expected!==undefined&&r.revision!==expected)throw Error("stale expected revision");
    return r;
  }
  async function session(){const r=await capture();return openSession(host,bound,r.revision);}
  async function recover(){
    const r=await capture(),j=await load();
    if(!j)return {status:"none",revision:r.revision};
    if(!validJournal(j,bound))return {status:"conflict",revision:r.revision};
    const p=j.pending;
    if(r.revision===p.base_revision&&digest(r.memory)===p.base_digest){
      try{checkDelta(r.memory,p,bound,r.revision);}catch{return {status:"conflict",revision:r.revision};}
      return {status:"not_applied",revision:r.revision};
    }
    if(j.candidate&&r.revision===j.candidate&&digest(r.memory)===p.next_digest){
      const c=await port!.inspectCommit(bound,j.candidate);
      if(c.sha===j.candidate&&same(c.parents,[p.base_revision])&&same(c.changed_paths,["state/memory.json"])&&same(c.memory,p.next)){
        const parent=await port!.inspectCommit(bound,p.base_revision);
        try{if(parent.sha!==p.base_revision)throw Error("parent mismatch");checkDelta(parent.memory,p,bound,p.base_revision);}catch{return {status:"conflict",revision:r.revision};}
        if(await port!.clear(bound,j))return {status:"committed",revision:r.revision,record_id:p.record_id};
      }
    }
    return {status:"conflict",revision:r.revision};
  }
  async function apply(expected:string,approval:string,stage:(a:Session)=>Promise<Pending>){
    if(!port)throw Error("persistence unavailable");
    if(typeof approval!=="string"||!approval.trim()||!sha.test(expected))throw Error("explicit write approval and revision required");
    const r=await capture(expected);
    if(!r.grant.stage||!["initialized","active"].includes(r.memory.installation.lifecycle)||!await port.authorize(bound,expected,approval))throw Error("write denied");
    if(await load())throw Error("pending journal requires reconciliation");
    const a=await openSession(host,bound,expected);
    const p=await stage(a);
    checkDelta(r.memory,p,bound,expected);
    const after=await capture(expected);
    if(!same(after.memory,r.memory)||!same(after.grant,r.grant)||!await port.authorize(bound,expected,approval))throw Error("authority or base changed");
    let j:Journal={pending:structuredClone(p),candidate:null};
    if(!await port.claim(bound,j))throw Error("journal occupied");
    // From here, errors retain the journal. No automatic retries or force updates.
    try{
      const candidate=await port.prepare(bound,expected,structuredClone(p.next));
      if(!sha.test(candidate)||candidate===expected)throw Error("invalid candidate");
      const c=await port.inspectCommit(bound,candidate);
      if(c.sha!==candidate||!same(c.parents,[expected])||!same(c.changed_paths,["state/memory.json"])||!same(c.memory,p.next))throw Error("prepared commit mismatch");
      const next={pending:j.pending,candidate};
      if(!await port.replace(bound,j,next))throw Error("journal changed");
      j=next;
      const latest=await capture(expected);
      if(!same(latest.memory,r.memory)||!same(latest.grant,r.grant)||!await port.authorize(bound,expected,approval))throw Error("authority or base changed");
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
      const raw={format:1,classification:"private",source_revision:r.revision,generated_at:at,max_age_ms:age,memory:r.memory};
      const json=JSON.stringify(raw);
      if(new TextEncoder().encode(json).byteLength>MAX_BYTES)throw Error("snapshot size limit");
      parseSnapshot(json);
      return {revision:r.revision,classification:"private",sha256:createHash("sha256").update(json).digest("hex"),json};
    }),
    refresh:(expected:string,approval:string,scope:string[],at:string,maxPages=20)=>{const requested=structuredClone(scope);return lane(()=>apply(expected,approval,async a=>(await a.refresh(requested,at,maxPages)).result.pending));},
    priority:(expected:string,approval:string,input:Parameters<Session["priority"]>[0])=>{const request=structuredClone(input);return lane(()=>apply(expected,approval,async a=>(await a.priority(request)).result.pending));},
    recover:()=>lane(recover),
    discardUnapplied:(approval:string)=>lane(async()=>{
      if(!port||typeof approval!=="string"||!approval.trim())throw Error("explicit resolution required");
      const j=await load(),r=await capture();
      if(!j||!validJournal(j,bound)||r.revision!==j.pending.base_revision||digest(r.memory)!==j.pending.base_digest)throw Error("not safely discardable");
      checkDelta(r.memory,j.pending,bound,r.revision);
      if(!await port.authorize(bound,r.revision,approval)||!await port.clear(bound,j))throw Error("discard denied");
      return {status:"discarded_unapplied",revision:r.revision};
    })
  };
}
