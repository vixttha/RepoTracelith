import { createHash } from "node:crypto";
import {validateAdvanced,rawDigest} from "./advanced.ts";
import type {AdvancedFields,MemoryRecord} from "./advanced.ts";
import { validate,append,project } from "../memory/core.ts";
import { buildMap } from "../mapping/core.ts";
import { canonical,digest,evidenceKey,kinds,normalizeResource,time,safe } from "../intelligence/collector.ts";
import type { Batch,Evidence,Kind } from "../intelligence/collector.ts";
const sha=/^[a-f0-9]{40}$/,hex64=/^[a-f0-9]{64}$/,rid=/^github\.com:[1-9][0-9]{0,19}$/;
const MAX=8*1024*1024;
const keys=["repositories","projects","relationships","observations","decisions","development","operations"] as const;
const eq=(a:unknown,b:unknown)=>digest(a)===digest(b);
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const exact=(x:any,ks:string[])=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const bytes=(x:unknown)=>Buffer.byteLength(JSON.stringify(x));
const rawHash=(s:string)=>createHash("sha256").update(s).digest("hex");
function assert(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg);}
function validateEvidence(e:Evidence){
  assert(exact(e,["repository","kind","key","data","event_at","source"])&&rid.test(e.repository)&&kinds.includes(e.kind)&&safe(e.key,500)&&safe(e.source,1000)&&(e.event_at===null||time(e.event_at)),"invalid evidence");
  const d=e.data as any;assert(d&&typeof d==="object"&&!Array.isArray(d),"invalid evidence data");
  let raw:any;
  switch(e.kind){
    case "repository": raw={id:Number(e.repository.slice(11)),full_name:d.name,archived:d.archived,visibility:d.visibility,description:d.description,default_branch:d.default_branch,updated_at:e.event_at};break;
    case "branch":case "tag":raw={name:String(d.ref).slice(e.kind==="branch"?11:10),commit:{sha:d.commit},protected:d.protected};break;
    case "release":raw={id:Number(e.key),tag_name:d.tag,draft:d.draft,prerelease:d.prerelease,published_at:d.published_at};break;
    case "issue":case "pull":raw={id:Number(e.key),number:Number(d.number),state:d.state,updated_at:e.event_at,draft:d.draft,merged_at:d.merged_at};break;
    case "tree":raw={path:d.path,sha:d.object,commit:d.commit,mode:d.mode,type:d.type};break;
    case "indicator":raw=d;break;
  }
  const normalized=normalizeResource(e.repository,e.kind,raw);
  assert(normalized&&eq(normalized,e),"noncanonical evidence");
}
export function validateBatch(b:Batch,allowed:string[]){
  assert(exact(b,["format","id","base_revision","scope","observed_at","records","coverage","requests"])&&b.format===1&&hex64.test(b.id)&&sha.test(b.base_revision)&&time(b.observed_at)&&Array.isArray(b.scope)&&b.scope.length<=1000&&new Set(b.scope).size===b.scope.length&&b.scope.every(r=>rid.test(r)&&allowed.includes(r))&&Array.isArray(b.records)&&b.records.length<=10000&&Array.isArray(b.coverage)&&b.coverage.length<=8000&&Number.isInteger(b.requests)&&b.requests>=0&&b.requests<=100&&bytes(b)<=MAX,"invalid evidence batch");
  const {id,...body}=b;assert(digest(body)===id,"batch digest mismatch");
  const receipts=new Map<string,any>();
  for(const c of b.coverage){const optional=Object.hasOwn(c,"retry_after_seconds");assert(exact(c,["repository","kind","status","error",...(optional?["retry_after_seconds"]:[])])&&b.scope.includes(c.repository)&&kinds.includes(c.kind)&&["complete","partial","unknown"].includes(c.status)&&(c.status==="complete"?c.error===null:["network","invalid_response","missing_scope","rate_limit","budget","conflict","truncated","unresolved"].includes(c.error??""))&&(!optional||(c.error==="rate_limit"&&Number.isSafeInteger(c.retry_after_seconds)&&c.retry_after_seconds!>=0&&c.retry_after_seconds!<=9999999999)),"invalid coverage");const k=c.repository+":"+c.kind;assert(!receipts.has(k),"duplicate coverage");receipts.set(k,c);}
  const seen=new Set<string>();for(const e of b.records){validateEvidence(e);const c=receipts.get(e.repository+":"+e.kind),k=evidenceKey(e);assert(c&&c.status!=="unknown"&&!seen.has(k)&&(!e.event_at||e.event_at<=b.observed_at),"uncovered or future evidence");seen.add(k);}
  for(const r of b.scope)assert(receipts.has(r+":repository"),"missing repository coverage");
}
type HistoryV2={schema_version:2;origin:{v1_json:string;sha256:string};legacy:any;batches:{batch:Batch;ingested_at:string}[]};
export type History=HistoryV2| (Omit<HistoryV2,"schema_version">&{schema_version:3}&AdvancedFields);
export function migrateV1(json:string):History{
  assert(typeof json==="string"&&Buffer.byteLength(json)<=MAX,"legacy input limit");const legacy=JSON.parse(json);validate(legacy);
  const h:History={schema_version:2,origin:{v1_json:json,sha256:rawHash(json)},legacy,batches:[]};validateHistory(h);return structuredClone(h);
}
export function validateHistory(h:unknown):asserts h is History{
  const m=h as History;assert((m?.schema_version===3?exact(m,["schema_version","origin","legacy","batches","migration","records"]):exact(m,["schema_version","origin","legacy","batches"])&&m.schema_version===2)&&exact(m.origin,["v1_json","sha256"])&&typeof m.origin.v1_json==="string"&&hex64.test(m.origin.sha256)&&rawHash(m.origin.v1_json)===m.origin.sha256&&Array.isArray(m.batches)&&m.batches.length<=1000&&bytes(m)<=MAX,"invalid history envelope");
  const original=JSON.parse(m.origin.v1_json);validate(original);validate(m.legacy);
  assert(eq(original.installation,m.legacy.installation)&&eq(original.scope,m.legacy.scope),"legacy authority changed");
  for(const k of keys)assert(eq(original[k],m.legacy[k].slice(0,original[k].length)),"legacy history removed");
  const ids=new Set<string>();let last="";for(const item of m.batches){assert(exact(item,["batch","ingested_at"])&&time(item.ingested_at)&&item.ingested_at>=item.batch.observed_at&&item.ingested_at>=last&&!ids.has(item.batch.id),"invalid history chronology");validateBatch(item.batch,m.legacy.scope.repositories);ids.add(item.batch.id);last=item.ingested_at;}
  const batches=new Map(m.batches.map(x=>[x.batch.id,x.batch]));
  for(const o of m.legacy.observations.slice(original.observations.length).filter(o=>o.source.reference.startsWith(bridgePrefix))){
    const [,batchId,evidenceId]=o.source.reference.split(":");
    const batch=batches.get(batchId),e=batch?.records.find(x=>x.kind==="repository"&&x.repository===o.subject.id&&locator(batch,x).id===evidenceId);
    assert(batch&&e,"missing repository bridge evidence");const expected=repositoryBridge(batch,e);
    assert(eq(o,expected.observation)&&eq(m.legacy.operations.find(x=>x.id===expected.operation.id),expected.operation),"invalid repository evidence bridge");
  }
  if(m.schema_version===3)validateAdvanced(m);
}
export function readHistory(json:string):History{assert(typeof json==="string"&&Buffer.byteLength(json)<=MAX,"history size limit");const parsed=JSON.parse(json);if(parsed?.schema_version===2||parsed?.schema_version===3){validateHistory(parsed);return structuredClone(parsed);}if(parsed?.installation?.schema_version===1&&parsed.schema_version===undefined)return migrateV1(json);throw Error("unsupported memory schema");}
export function appendBatch(h:History,b:Batch,expected:string,actual:string,ingested_at:string):History{
  validateHistory(h);validateBatch(b,h.legacy.scope.repositories);assert(sha.test(expected)&&expected===actual,"stale history revision");
  const prior=h.batches.find(x=>x.batch.id===b.id);if(prior){assert(eq(prior.batch,b),"replay mismatch");return structuredClone(h);}
  assert(b.base_revision===expected,"batch base mismatch");
  const next=structuredClone(h);next.batches.push({batch:structuredClone(b),ingested_at});validateHistory(next);return next;
}
export function appendLegacy(h:History,additions:Parameters<typeof append>[1],expected:string,actual:string):History{validateHistory(h);const next={...h,legacy:append(h.legacy,additions,expected,actual)};validateHistory(next);return structuredClone(next);}
export function legacySnapshot(h:History,revision:string,at:string,age:number){validateHistory(h);project(h.legacy,revision,at,age,"private");return {format:1,classification:"private",source_revision:revision,generated_at:at,max_age_ms:age,memory:structuredClone(h.legacy),limitations:"legacy-only compatibility snapshot; rich evidence omitted"};}
const locator=(b:Batch,e:Evidence)=>({id:digest([b.id,evidenceKey(e)]),batch_id:b.id,observed_at:b.observed_at,source:e.source,event_at:e.event_at,repository:e.repository});
const bridgeUUID=(parts:unknown[])=>{const h=digest(parts);return h.slice(0,8)+"-"+h.slice(8,12)+"-5"+h.slice(13,16)+"-8"+h.slice(17,20)+"-"+h.slice(20,32);};
const bridgePrefix="rt-v2:";
function repositoryBridge(batch:Batch,e:Evidence){
  assert(e.kind==="repository"&&batch.coverage.some(c=>c.repository===e.repository&&c.kind==="repository"&&c.status==="complete"),"complete repository evidence required");
  const loc=locator(batch,e),operation={id:bridgeUUID(["repository-evidence-receipt",batch.id,e.repository]),scope:[e.repository],base_revision:batch.base_revision,at:batch.observed_at,outcome:"complete",errors:[]};
  const observation={id:bridgeUUID(["repository-evidence-observation",loc.id]),subject:{kind:"repository",id:e.repository},field:"name",value:e.data.name,source:{repository:e.repository,kind:"repository",reference:bridgePrefix+batch.id+":"+loc.id},observed_at:batch.observed_at,scan:operation.id,completeness:"complete",supersedes:[]};
  return {operation,observation};
}
// Only an explicit membership proposal can materialize a compatibility observation.
// No new provider request, invented scan, or changed original v2 evidence.
export function resolveMembershipEvidence(h:History,revision:string,repository:string,ids:string[],at:string){
  validateHistory(h);assert(time(at)&&Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length,"invalid proposal evidence");
  let next=h;const resolved:string[]=[];
  for(const id of ids){
    if(next.legacy.observations.some(o=>o.id===id)){resolved.push(id);continue;}
    assert(hex64.test(id),"unknown evidence");
    let found:{batch:Batch;e:Evidence}|undefined;
    for(const item of h.batches){
      if(item.ingested_at>at||item.batch.observed_at>at)continue;
      const e=item.batch.records.find(e=>e.repository===repository&&e.kind==="repository"&&locator(item.batch,e).id===id);
      if(e){found={batch:item.batch,e};break;}
    }
    assert(found,"unrelated or future repository evidence");
    const {operation,observation}=repositoryBridge(found.batch,found.e),oldOp=next.legacy.operations.find(o=>o.id===operation.id),oldObs=next.legacy.observations.find(o=>o.id===observation.id);
    assert((!oldOp||eq(oldOp,operation))&&(!oldObs||eq(oldObs,observation)),"repository evidence bridge mismatch");
    if(!oldObs)next=appendLegacy(next,{operations:oldOp?[]:[operation],observations:[observation]},revision,revision);
    resolved.push(observation.id);
  }
  return {history:next,evidence:resolved};
}

export function historyView(h:History,revision:string,at:string,age:number,destination:"private"){
  validateHistory(h);assert(destination==="private"&&sha.test(revision)&&time(at)&&Number.isSafeInteger(age)&&age>=0,"invalid private history projection");
  const legacy=project(h.legacy,revision,at,age,"private"),graph=buildMap(h.legacy,revision,at,age,"private");
  const visible=h.batches.filter(x=>x.ingested_at<=at&&x.batch.observed_at<=at),timeline:any[]=[],profiles:any[]=[];
  const stale=(s:string)=>Date.parse(at)-Date.parse(s)>age;
  const evidence=(b:Batch,e:Evidence)=>({...structuredClone(e),evidence:locator(b,e),stale:stale(b.observed_at)});
  const groupKey=(r:string,k:Kind)=>r+":"+k;
  const scansByKey=new Map<string,{b:Batch;c:Batch["coverage"][number]}[]>(),recordsByBatch=new Map<string,Map<string,Evidence[]>>();
  for(const {batch:b} of visible){
    const index=new Map<string,Evidence[]>();recordsByBatch.set(b.id,index);
    for(const e of b.records){const k=groupKey(e.repository,e.kind),rows=index.get(k);if(rows)rows.push(e);else index.set(k,[e]);}
    for(const c of b.coverage){const k=groupKey(c.repository,c.kind),rows=scansByKey.get(k),s={b,c};if(rows)rows.push(s);else scansByKey.set(k,[s]);}
  }
  const repoNodes=new Map(graph.nodes.filter(n=>n.kind==="repository").map(n=>[n.record_id,n]));
  for(const repository of h.legacy.scope.repositories){
    const resources:any[]=[];
    for(const kind of kinds){
      const records=(b:Batch)=>recordsByBatch.get(b.id)?.get(groupKey(repository,kind))??[];
      const scans=(scansByKey.get(groupKey(repository,kind))??[]).sort((a,b)=>cmp(a.b.observed_at,b.b.observed_at)||cmp(a.b.id,b.b.id));
      const complete=scans.filter(s=>s.c.status==="complete"),clock=complete.at(-1)?.b.observed_at,latest=scans.at(-1)?.b.observed_at;
      const selected=clock?complete.filter(s=>s.b.observed_at===clock):[];
      const flatten=(xs:typeof scans)=>xs.flatMap(s=>records(s.b).map(e=>evidence(s.b,e)));
      const current=flatten(selected),partial=flatten(scans.filter(s=>s.c.status==="partial"&&(!clock||s.b.observed_at>=clock)));
      const grouped=new Map<string,string>();let conflict=false;
      for(const e of [...current,...partial]){const k=evidenceKey(e),v=digest(e.data);if(grouped.has(k)&&grouped.get(k)!==v)conflict=true;grouped.set(k,v);}
      const completeSets=selected.map(s=>digest(records(s.b)));if(new Set(completeSets).size>1)conflict=true;
      resources.push({kind,coverage:latest?scans.filter(s=>s.b.observed_at===latest).map(s=>({...s.c,batch_id:s.b.id,observed_at:latest})):[{status:"unknown",error:"not_collected"}],last_complete:clock??null,last_complete_receipts:selected.map(s=>({...s.c,batch_id:s.b.id,observed_at:clock})),latest_attempt:latest??null,current,partial,conflict,stale:clock?stale(clock):null});
    }
    const node=repoNodes.get(repository);
    const facts=resources.find(r=>r.kind==="repository").current;
    const label=facts.length===1?facts[0].data.name:node?.label??repository;
    profiles.push({repository,label,registered:!!node,identity_time:"unknown",resources,owner:legacy.owner.filter((g:any)=>g.key.startsWith("repository:"+repository+":")),development:legacy.development.filter((g:any)=>g.key.startsWith("repository:"+repository+":"))});
  }
  for(const i of visible)for(const e of i.batch.records)timeline.push({kind:"evidence",at:i.batch.observed_at,ingested_at:i.ingested_at,record:evidence(i.batch,e)});
  for(const [kind,clock] of [["observations","observed_at"],["decisions","at"],["development","at"],["operations","at"]] as const)for(const record of h.legacy[kind].filter((r:any)=>r[clock]<=at))timeline.push({kind,at:record[clock],record});
  const hashes=new Map<any,string>();const tie=(row:any)=>{let key=hashes.get(row);if(key===undefined){key=digest(row);hashes.set(row,key);}return key;};
  timeline.sort((a,b)=>cmp(a.at,b.at)||cmp(tie(a),tie(b)));
  const projects=graph.nodes.filter(n=>n.kind==="project").map(n=>({id:n.record_id,title:n.label,identity_time:"unknown",confirmed_members:graph.edges.filter(e=>e.target===n.id&&e.kind==="member_of"&&e.status==="owner_confirmed"&&e.decision&&e.decision.at<=at).map(e=>e.source.slice(11)),proposals:graph.edges.filter(e=>e.target===n.id&&e.kind==="member_of"&&e.status==="proposed"),owner:legacy.owner.filter((g:any)=>g.key.startsWith(n.id+":"))}));
  const dependencies:any[]=[],aliases=new Map<string,{repository:string;evidence:any}[]>();
  for(const p of profiles)for(const e of p.resources.find(r=>r.kind==="repository").current){const name=String(e.data.name).split("/").at(-1)!,row={repository:p.repository,evidence:e.evidence},rows=aliases.get(name);if(rows)rows.push(row);else aliases.set(name,[row]);}
  for(const p of profiles)for(const e of p.resources.find(r=>r.kind==="indicator").current)for(const d of e.data.dependencies as string[])for(const n of aliases.get(d)??[]){
    if(n.repository!==p.repository)dependencies.push({source:p.repository,target:n.repository,status:"proposed",reason:"Declared package name matches repository alias; package identity unverified.",evidence:[e.evidence,n.evidence]});
  }
  return structuredClone({schema_version:2,classification:"private",installation_id:legacy.installation_id,revision,at,profiles,projects,dependencies,graph,timeline,limitations:["Legacy identity and relationship creation times unknown","Resource lists are not atomic provider snapshots","Old viewer receives only explicit legacy projection"]});
}
export function searchHistory(view:ReturnType<typeof historyView>,query:string,limit=50){
  assert(typeof query==="string"&&query.length<=200&&Number.isInteger(limit)&&limit>=1&&limit<=200,"invalid search");const q=query.trim().toLowerCase();
  const all=view.profiles.filter(p=>!q||[p.repository,p.label].some(x=>String(x).toLowerCase().includes(q)));
  return structuredClone({total:all.length,rows:all.slice(0,limit),truncated:all.length>limit});
}

export function initialAdvanced(h:History):History{
 validateHistory(h);assert(h.schema_version===2&&h.batches.length===0&&["repositories","projects","relationships","observations","decisions","development","operations"].every(k=>h.legacy[k].length===0),"fresh genesis required");
 const next={...structuredClone(h),schema_version:3 as const,migration:null,records:[]};validateHistory(next);return next;
}
export function migrateAdvanced(raw:string,expected:string,actual:string,at:string):History{
 assert(sha.test(expected)&&expected===actual&&time(at),"invalid migration binding");const h=readHistory(raw);
 if(h.schema_version===3)return h;
 const source=JSON.parse(raw),from=source.schema_version===2?2:1;
 assert(h.batches.every(x=>x.ingested_at<=at),"migration clock precedes recorded evidence");
 const next={...h,schema_version:3 as const,migration:{from:from as 1|2,revision:expected,sha256:rawDigest(raw),at},records:[]};
 validateHistory(next);return structuredClone(next);
}
export function appendAdvanced(h:History,record:MemoryRecord,expected:string,actual:string):History{
 validateHistory(h);assert(h.schema_version===3&&sha.test(expected)&&expected===actual,"v3 and exact revision required");
 const old=h.records.find(r=>r.id===record.id);if(old){assert(eq(old,record),"memory record identity conflict");return structuredClone(h);}
 const next={...structuredClone(h),records:[...h.records,structuredClone(record)]};validateHistory(next);return next;
}
