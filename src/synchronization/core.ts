import { kinds,collectIntelligence,digest,evidenceKey,time } from "../intelligence/collector.ts";
import type { Kind,Batch,Evidence } from "../intelligence/collector.ts";
import type { Transport } from "../discovery/github.ts";
import { validateHistory,validateBatch,appendBatch,historyView } from "../memory/history.ts";
import type { History } from "../memory/history.ts";
export type RefreshRequest={scope:string[];resources?:Kind[];at:string;maxAgeMs:number;force?:boolean;maxRequests?:number;maxPages?:number};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const check=(x:unknown,m:string)=>{if(!x)throw Error(m);};
function validatedRefresh(h:History,request:RefreshRequest,allowed:string[]){
  validateHistory(h);const q=structuredClone(request),resources=q.resources??[...kinds];
  check(Array.isArray(q.scope)&&q.scope.length<=1000&&new Set(q.scope).size===q.scope.length&&q.scope.every(r=>allowed.includes(r)&&h.legacy.scope.repositories.includes(r))&&time(q.at)&&Number.isSafeInteger(q.maxAgeMs)&&q.maxAgeMs>=0&&Array.isArray(resources)&&resources.length>0&&new Set(resources).size===resources.length&&resources.every(k=>kinds.includes(k))&&(q.force===undefined||typeof q.force==="boolean"),"invalid scoped refresh");
  check(q.maxRequests===undefined||(Number.isInteger(q.maxRequests)&&q.maxRequests>=1&&q.maxRequests<=100),"invalid request budget");
  check(q.maxPages===undefined||(Number.isInteger(q.maxPages)&&q.maxPages>=1&&q.maxPages<=20),"invalid page budget");
  check(h.batches.every(x=>x.ingested_at<=q.at),"refresh clock precedes history");
  return {q,resources};
}
export function planRefresh(h:History,request:RefreshRequest,allowed:string[]){
  const {q,resources}=validatedRefresh(h,request,allowed);
  const view=historyView(h,"0".repeat(40),q.at,q.maxAgeMs,"private");
  const byRepository=new Map(view.profiles.map(p=>[p.repository,p]));
  const selected:{repository:string;resources:Kind[]}[]=[],skipped:{repository:string;kind:Kind;reason:string;eligible_at?:string}[]=[];
  for(const repository of [...q.scope].sort(cmp)){
    const item=selectResources(byRepository.get(repository)!,resources,q.at,q.maxAgeMs,!!q.force);
    if(item.resources.length)selected.push({repository,resources:item.resources});
    skipped.push(...item.skipped);
  }
  // A mandatory identity/head check may turn a previously fresh resource into a selected prerequisite.
  return {at:q.at,selected,skipped,maxRequests:q.maxRequests??100,maxPages:q.maxPages??20};
}
/** Same resource selection rules for both legacy and policy planners. */
function selectResources(profile:ReturnType<typeof historyView>["profiles"][number],resources:Kind[],at:string,age:number,force:boolean){
  const repository=profile.repository,retry=Math.max(0,...profile.resources.flatMap(r=>r.coverage.filter((c:any)=>c.error==="rate_limit"&&Number.isSafeInteger(c.retry_after_seconds)).map((c:any)=>Date.parse(c.observed_at)+c.retry_after_seconds*1000)));
  const chosen:Kind[]=[],skipped:{repository:string;kind:Kind;reason:string;eligible_at?:string}[]=[];
  for(const kind of kinds.filter(k=>resources.includes(k))){
    const r=profile.resources.find(x=>x.kind===kind)!;
    if(retry>Date.parse(at)){skipped.push({repository,kind,reason:"rate_limit",eligible_at:new Date(retry).toISOString()});continue;}
    if(force||r.conflict||r.last_complete===null||Date.parse(at)-Date.parse(r.last_complete)>age||r.coverage.some(c=>c.status!=="complete"))chosen.push(kind);else skipped.push({repository,kind,reason:"fresh"});
  }
  if(chosen.length){if(!chosen.includes("repository"))chosen.unshift("repository");if(chosen.some(k=>k==="tree"||k==="indicator")&&!chosen.includes("branch"))chosen.push("branch");}
  return {resources:kinds.filter(k=>chosen.includes(k)),skipped:skipped.filter(s=>!chosen.includes(s.kind))};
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
  const v=historyView(h,b.base_revision,b.observed_at,0,"private"),out:any[]=[],profiles=new Map(v.profiles.map(p=>[p.repository,p])),records=new Map<string,Evidence[]>();
  for(const e of b.records){const k=e.repository+":"+e.kind,rows=records.get(k);if(rows)rows.push(e);else records.set(k,[e]);}
  const loc=(e:Evidence)=>digest([b.id,evidenceKey(e)]);
  for(const c of b.coverage){
    const r=profiles.get(c.repository)?.resources.find(x=>x.kind===c.kind);
    const old=new Map<string,any>();for(const e of r?.current??[])old.set(e.key,e);
    const fresh=records.get(c.repository+":"+c.kind)??[],seen=new Set(fresh.map(e=>e.key));
    if(c.status!=="complete"||r?.conflict){out.push({repository:c.repository,kind:c.kind,status:"uncertain",receipt:b.id,reason:c.status!=="complete"?c.status:"prior_conflict"});continue;}
    for(const e of fresh){const before=old.get(e.key);if(!before||digest([before.data,before.event_at])!==digest([e.data,e.event_at]))out.push({repository:c.repository,kind:c.kind,key:e.key,status:before?"changed":"observed_new",prior:before?.evidence.id??null,evidence:loc(e),receipt:b.id});}
    if(r?.last_complete)for(const e of old.values())if(!seen.has(e.key))out.push({repository:c.repository,kind:c.kind,key:e.key,status:"not_observed_in_complete_scan",prior:e.evidence.id,receipt:b.id});
  }
  return out;
}
export async function stageSynchronization(h:History,revision:string,request:RefreshRequest,allowed:string[],transport:Transport){
  const q=structuredClone(request);return collectPlanned(h,revision,q,allowed,transport,planRefresh(h,q,allowed));
}
async function collectPlanned(h:History,revision:string,q:RefreshRequest,allowed:string[],transport:Transport,plan:ReturnType<typeof planRefresh>){
  const records:Evidence[]=[],coverage:Batch["coverage"]=[],scope:string[]=[],reused:any[]=[];let requests=0,stopped=false;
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

export const refreshIntervals=Object.freeze({high:1800000,active:7200000,maintained:43200000,inactive:86400000,historical:604800000,retired:2592000000,unknown:7200000} as const);
export type RefreshTier=keyof typeof refreshIntervals;
export type AutomationPolicy={startAt:string;repositories:{repository:string;tier:RefreshTier;intervalMs?:number;enabled?:boolean}[];maxRequests:number;maxPages:number;resources?:Kind[]};
export type AutomationTrigger={mode:"manual"|"scheduled"|"intelligent"|"event";at:string;scope?:string[];event?:{repository:string;observedAt:string;id:string}};
const tiers=Object.keys(refreshIntervals);
const keys=(o:unknown,allowed:string[])=>!!o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const iso=(ms:number)=>new Date(ms).toISOString();
/** Owner-supplied policy and trusted host clock; event is a hint, not evidence or authority. */
export function planAutomation(h:History,policy:AutomationPolicy,trigger:AutomationTrigger,allowed:string[]){
  const p=structuredClone(policy),t=structuredClone(trigger);
  check(keys(p,["startAt","repositories","maxRequests","maxPages","resources"])&&time(p.startAt)&&Array.isArray(p.repositories)&&p.repositories.length>0&&p.repositories.length<=1000,"invalid automation policy");
  check(keys(t,["mode","at","scope","event"])&&["manual","scheduled","intelligent","event"].includes(t.mode)&&time(t.at),"invalid automation trigger");
  const resources=p.resources??[...kinds],now=Date.parse(t.at),start=Date.parse(p.startAt);
  const ids=p.repositories.map(r=>r?.repository);
  check(new Set(ids).size===ids.length&&p.repositories.every(r=>keys(r,["repository","tier","intervalMs","enabled"])&&tiers.includes(r.tier)&&allowed.includes(r.repository)&&h.legacy.scope.repositories.includes(r.repository)&&(r.enabled===undefined||typeof r.enabled==="boolean")&&(r.intervalMs===undefined||Number.isSafeInteger(r.intervalMs)&&r.intervalMs>=60000&&r.intervalMs<=2592000000)),"invalid automation repository");
  check(t.scope===undefined||Array.isArray(t.scope)&&t.scope.length>0&&new Set(t.scope).size===t.scope.length&&t.scope.every(r=>ids.includes(r)),"invalid automation scope");
  check(Number.isInteger(p.maxRequests)&&p.maxRequests>=1&&p.maxRequests<=100&&Number.isInteger(p.maxPages)&&p.maxPages>=1&&p.maxPages<=20,"invalid automation budget");
  // Validate clock, schema, resources, and scope via the existing planner even on a no-op.
  const refresh={scope:ids,at:t.at,resources,maxAgeMs:0,maxRequests:p.maxRequests,maxPages:p.maxPages};
  check(p.resources===undefined||Array.isArray(p.resources),"invalid automation resources");
  validatedRefresh(h,refresh,allowed);
  if(t.mode==="event"){
    const e=t.event;
    check(keys(e,["repository","observedAt","id"])&&!!e&&ids.includes(e.repository)&&typeof e.id==="string"&&/^[A-Za-z0-9._:-]{1,128}$/.test(e.id)&&time(e.observedAt)&&Date.parse(e.observedAt)<=now&&Date.parse(e.observedAt)>=Math.max(start,now-86400000)&&(!t.scope||t.scope.length===1&&t.scope[0]===e.repository),"invalid event hint");
  }else check(t.event===undefined,"unexpected event hint");
  const chosen=new Set(t.mode==="event"?[t.event!.repository]:t.scope??ids);
  const last=new Map<string,Map<Kind,number>>();let cooldown=0;
  for(const {batch:b} of h.batches)for(const c of b.coverage){
    const when=Date.parse(b.observed_at);let m=last.get(c.repository);if(!m){m=new Map();last.set(c.repository,m);}
    m.set(c.kind,Math.max(m.get(c.kind)??-Infinity,when));
    if(c.error==="rate_limit"&&Number.isSafeInteger(c.retry_after_seconds))cooldown=Math.max(cooldown,when+c.retry_after_seconds!*1000);
  }
  const selected:ReturnType<typeof planRefresh>["selected"]=[],skipped:ReturnType<typeof planRefresh>["skipped"]=[],rows:any[]=[];
  const profiles=new Map(historyView(h,"0".repeat(40),t.at,0,"private").profiles.map(p=>[p.repository,p]));
  const candidates:{repository:string;resources:Kind[];last:number;priority:number}[]=[];
  for(const r of p.repositories){
    const interval=r.intervalMs??refreshIntervals[r.tier],slot=now<start?null:start+Math.floor((now-start)/interval)*interval;
    const lastByKind=last.get(r.repository),attempts=resources.map(k=>lastByKind?.get(k)??-Infinity);
    const attempted=slot!==null&&attempts.every(n=>n>=slot),oldest=Math.min(...attempts);
    const eventDuplicate=t.mode==="event"&&attempts.every(n=>n>=Date.parse(t.event!.observedAt));
    let reason=r.enabled===false?"disabled":!chosen.has(r.repository)?"outside_selection":slot===null?"not_started":cooldown>now?"rate_limit":t.mode==="event"&&eventDuplicate?"attempted":t.mode!=="manual"&&t.mode!=="event"&&attempted?"attempted":null;
    const force=t.mode==="manual"||t.mode==="event";
    if(!reason){
      const item=selectResources(profiles.get(r.repository)!,resources,t.at,interval-1,force);
      if(item.resources.length){candidates.push({repository:r.repository,resources:item.resources,last:oldest,priority:r.tier==="unknown"?tiers.indexOf("active"):tiers.indexOf(r.tier)});skipped.push(...item.skipped);}
      else reason=item.skipped.some(x=>x.reason==="rate_limit")?"rate_limit":"fresh";
    }
    const next=reason==="disabled"||reason==="outside_selection"?null:reason==="rate_limit"?iso(Math.max(now,cooldown)):slot===null?p.startAt:reason==="attempted"||reason==="fresh"?iso(slot+interval):t.at;
    rows.push({repository:r.repository,tier:r.tier,last_attempt:Number.isFinite(oldest)?iso(oldest):null,slot:slot===null?null:iso(slot),next_at:next,status:reason??"due"});
    if(reason)for(const kind of resources)skipped.push({repository:r.repository,kind,reason,...(reason==="rate_limit"&&cooldown>now?{eligible_at:iso(cooldown)}:{})});
  }
  // Least recently attempted first prevents fixed-ID/priority starvation when budget is scarce.
  candidates.sort((a,b)=>a.last-b.last||a.priority-b.priority||cmp(a.repository,b.repository));
  selected.push(...candidates.map(({repository,resources})=>({repository,resources})));
  return {mode:t.mode,at:t.at,next_at:rows.map(r=>r.next_at).filter(x=>x!==null).sort()[0]??null,rows,plan:{at:t.at,selected,skipped,maxRequests:p.maxRequests,maxPages:p.maxPages}};
}
export async function stageAutomation(h:History,revision:string,policy:AutomationPolicy,trigger:AutomationTrigger,allowed:string[],transport:Transport){
  const p=structuredClone(policy),t=structuredClone(trigger),automation=planAutomation(h,p,t,allowed);
  const result=await collectPlanned(h,revision,{scope:p.repositories.map(r=>r.repository),at:t.at,maxAgeMs:0},allowed,transport,automation.plan);
  const next=planAutomation(result.next,p,{mode:"scheduled",at:t.at},allowed);
  return {...result,automation,next_at:next.next_at};
}
/** Health reflects recorded coverage only, never an assertion that a scheduler is installed. */
export function synchronizationHealth(h:History,revision:string,at:string,age:number){
  return healthFromProjection(historyView(h,revision,at,age,"private"));
}
export function healthFromProjection(v:ReturnType<typeof historyView>){
  return v.profiles.map(p=>({repository:p.repository,resources:p.resources.map(r=>({kind:r.kind,last_attempt:r.latest_attempt,last_complete:r.last_complete,status:r.conflict?"conflict":!r.latest_attempt?"unknown":r.coverage.some(c=>c.status!=="complete")?"incomplete":r.stale?"stale":"current",receipts:r.coverage.flatMap(c=>"batch_id" in c?[c.batch_id]:[])}))}));
}
