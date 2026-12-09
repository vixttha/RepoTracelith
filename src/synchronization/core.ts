import { kinds,collectIntelligence,digest,evidenceKey,time } from "../intelligence/collector.ts";
import type { Kind,Batch,Evidence } from "../intelligence/collector.ts";
import type { Transport } from "../discovery/github.ts";
import { validateHistory,validateBatch,appendBatch,historyView } from "../memory/history.ts";
import type { History } from "../memory/history.ts";
export type RefreshRequest={scope:string[];resources?:Kind[];at:string;maxAgeMs:number;force?:boolean;maxRequests?:number;maxPages?:number};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const check=(x:unknown,m:string)=>{if(!x)throw Error(m);};
export function planRefresh(h:History,request:RefreshRequest,allowed:string[]){
  validateHistory(h);const q=structuredClone(request),resources=q.resources??[...kinds];
  check(Array.isArray(q.scope)&&q.scope.length<=1000&&new Set(q.scope).size===q.scope.length&&q.scope.every(r=>allowed.includes(r)&&h.legacy.scope.repositories.includes(r))&&time(q.at)&&Number.isSafeInteger(q.maxAgeMs)&&q.maxAgeMs>=0&&Array.isArray(resources)&&resources.length>0&&new Set(resources).size===resources.length&&resources.every(k=>kinds.includes(k))&&(q.force===undefined||typeof q.force==="boolean"),"invalid scoped refresh");
  check(q.maxRequests===undefined||(Number.isInteger(q.maxRequests)&&q.maxRequests>=1&&q.maxRequests<=100),"invalid request budget");
  check(q.maxPages===undefined||(Number.isInteger(q.maxPages)&&q.maxPages>=1&&q.maxPages<=20),"invalid page budget");
  check(h.batches.every(x=>x.ingested_at<=q.at),"refresh clock precedes history");
  const view=historyView(h,"0".repeat(40),q.at,q.maxAgeMs,"private");
  const selected:{repository:string;resources:Kind[]}[]=[],skipped:{repository:string;kind:Kind;reason:string;eligible_at?:string}[]=[];
  for(const repository of [...q.scope].sort(cmp)){
    const profile=view.profiles.find(p=>p.repository===repository)!;
    const retry=Math.max(0,...profile.resources.flatMap(r=>r.coverage.filter((c:any)=>c.error==="rate_limit"&&Number.isSafeInteger(c.retry_after_seconds)).map((c:any)=>Date.parse(c.observed_at)+c.retry_after_seconds*1000)));
    const chosen:Kind[]=[];
    for(const kind of kinds.filter(k=>resources.includes(k))){
      const r=profile.resources.find(x=>x.kind===kind)!;
      if(retry>Date.parse(q.at)){skipped.push({repository,kind,reason:"rate_limit",eligible_at:new Date(retry).toISOString()});continue;}
      if(q.force||r.conflict||r.stale!==false||r.coverage.some((c:any)=>c.status!=="complete"))chosen.push(kind);else skipped.push({repository,kind,reason:"fresh"});
    }
    if(chosen.length){if(!chosen.includes("repository"))chosen.unshift("repository");if(chosen.some(k=>k==="tree"||k==="indicator")&&!chosen.includes("branch"))chosen.push("branch");selected.push({repository,resources:kinds.filter(k=>chosen.includes(k))});}
  }
  // A mandatory identity/head check may turn a previously fresh resource into a selected prerequisite.
  return {at:q.at,selected,skipped:skipped.filter(s=>!selected.some(p=>p.repository===s.repository&&p.resources.includes(s.kind))),maxRequests:q.maxRequests??100,maxPages:q.maxPages??20};
}
function priorImmutable(h:History,repository:string){
  for(const {batch:b} of [...h.batches].reverse()){
    const records=b.records.filter(e=>e.repository===repository),complete=(k:Kind)=>b.coverage.some(c=>c.repository===repository&&c.kind===k&&c.status==="complete");
    if(!complete("tree")||!complete("indicator")||!complete("branch")||!complete("repository"))continue;
    const info=records.find(e=>e.kind==="repository"),branch=records.find(e=>e.kind==="branch"&&e.key==="refs/heads/"+info?.data.default_branch),commit=branch?.data.commit;
    const tree=records.filter(e=>e.kind==="tree"),indicators=records.filter(e=>e.kind==="indicator");
    if(typeof commit!=="string"||!tree.length||tree.some(e=>e.data.commit!==commit)||indicators.some(e=>e.data.commit!==commit||!tree.some(t=>t.key===e.key&&t.data.object===e.data.blob)))continue;
    return {repository,commit,tree,indicators,batch_id:b.id};
  }
}
export function summarizeChanges(h:History,b:Batch){
  validateHistory(h);validateBatch(b,h.legacy.scope.repositories);
  const v=historyView(h,b.base_revision,b.observed_at,0,"private"),out:any[]=[];
  const loc=(e:Evidence)=>digest([b.id,evidenceKey(e)]);
  for(const c of b.coverage){
    const r=v.profiles.find(p=>p.repository===c.repository)?.resources.find(x=>x.kind===c.kind);
    const old=new Map<string,any>();for(const e of r?.current??[])old.set(e.key,e);
    const fresh=b.records.filter(e=>e.repository===c.repository&&e.kind===c.kind),seen=new Set(fresh.map(e=>e.key));
    if(c.status!=="complete"||r?.conflict){out.push({repository:c.repository,kind:c.kind,status:"uncertain",receipt:b.id,reason:c.status!=="complete"?c.status:"prior_conflict"});continue;}
    for(const e of fresh){const before=old.get(e.key);if(!before||digest([before.data,before.event_at])!==digest([e.data,e.event_at]))out.push({repository:c.repository,kind:c.kind,key:e.key,status:before?"changed":"observed_new",prior:before?.evidence.id??null,evidence:loc(e),receipt:b.id});}
    if(r?.last_complete)for(const e of old.values())if(!seen.has(e.key))out.push({repository:c.repository,kind:c.kind,key:e.key,status:"not_observed_in_complete_scan",prior:e.evidence.id,receipt:b.id});
  }
  return out;
}
export async function stageSynchronization(h:History,revision:string,request:RefreshRequest,allowed:string[],transport:Transport){
  const q=structuredClone(request),plan=planRefresh(h,q,allowed),records:Evidence[]=[],coverage:Batch["coverage"]=[],scope:string[]=[],reused:any[]=[];let requests=0,stopped=false;
  for(const item of plan.selected){
    if(stopped||requests>=plan.maxRequests){for(const kind of item.resources)plan.skipped.push({repository:item.repository,kind,reason:stopped?"rate_limit":"budget"});continue;}
    const cache=priorImmutable(h,item.repository);
    const b=await collectIntelligence({scope:[item.repository],revision,at:q.at,resources:item.resources,maxRequests:plan.maxRequests-requests,maxPages:plan.maxPages},transport,cache,()=>{reused.push({repository:item.repository,commit:cache!.commit,prior_batch:cache!.batch_id});});
    requests+=b.requests;scope.push(item.repository);records.push(...b.records);coverage.push(...b.coverage);if(b.coverage.some(c=>c.error==="rate_limit"))stopped=true;
  }
  if(!scope.length)return {plan,reused,changes:[],batch:null,next:structuredClone(h)};
  records.sort((a,b)=>cmp(evidenceKey(a),evidenceKey(b)));coverage.sort((a,b)=>cmp(a.repository+":"+a.kind,b.repository+":"+b.kind));
  const body={format:1 as const,base_revision:revision,scope,observed_at:q.at,records,coverage,requests},batch={...body,id:digest(body)};
  validateBatch(batch,allowed);
  return {plan,reused,changes:summarizeChanges(h,batch),batch,next:appendBatch(h,batch,revision,revision,q.at)};
}

export type ScheduledRefresh=RefreshRequest&{startAt:string;intervalMs:number};
/** One current UTC slot, no backfill. A recorded attempt is not a success. */
export function planScheduledRefresh(h:History,request:ScheduledRefresh,allowed:string[]){
  const q=structuredClone(request),{startAt,intervalMs,...refresh}=q;
  check(time(startAt)&&time(q.at)&&Number.isSafeInteger(intervalMs)&&intervalMs>=60000&&intervalMs<=30*86400000,"invalid schedule");
  const full=planRefresh(h,refresh,allowed);
  const now=Date.parse(q.at),start=Date.parse(startAt);
  if(now<start)return {slot:null,next_at:startAt,attempted:[],eligible:[],plan:null};
  const slot=new Date(start+Math.floor((now-start)/intervalMs)*intervalMs).toISOString();
  const resources=q.resources??[...kinds];
  const attempted=q.scope.filter(repository=>resources.every(kind=>h.batches.some(i=>i.ingested_at<=q.at&&i.batch.observed_at>=slot&&i.batch.observed_at<=q.at&&i.batch.coverage.some(c=>c.repository===repository&&c.kind===kind))));
  const eligible=q.scope.filter(r=>!attempted.includes(r));
  const ids=new Set(eligible);
  const plan={...full,selected:full.selected.filter(x=>ids.has(x.repository)),skipped:full.skipped.filter(x=>ids.has(x.repository))};
  return {slot,next_at:new Date(Date.parse(slot)+intervalMs).toISOString(),attempted,eligible,plan};
}
