// Ordinary synthetic comparison; exact baseline checked out by CI. No real private data.
import assert from "node:assert/strict";
import {performance} from "node:perf_hooks";
import {Session} from "node:inspector";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {createHash} from "node:crypto";
import {stateV3,end,since} from "./dashboard-v3-fixture.mjs";
import {QUERY_KINDS,CONTEXT_PROFILES} from "../src/agent/intelligence.ts";
import {fixture,r,id} from "./dashboard-fixture.mjs";
import {mock,revision,at,later} from "./intelligence-fixture.mjs";
import {migrateV1,appendBatch} from "../src/memory/history.ts";
import {collectIntelligence} from "../src/intelligence/collector.ts";
const root=resolve(process.argv[2]),candidate=resolve(".");
const load=async root=>{const m=async p=>import(pathToFileURL(resolve(root,p)).href);return {history:(await m("src/memory/history.ts")).historyView,query:(await m("src/agent/intelligence.ts")).queryIntelligence,adopt:(await m("src/agent/intelligence.ts")).adoptionContext,dash:(await m("src/dashboard/v3-export.ts")).exportDashboard,rich:(await m("src/dashboard/export.ts")).exportRich,plan:(await m("src/synchronization/core.ts")).planRefresh,stage:(await m("src/synchronization/core.ts")).stageSynchronization};};
const old=await load(root),next=await load(candidate),hash=x=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const stable=x=>{const y=structuredClone(x);if(y?.product?.development_revision) y.product.development_revision="normalized_revision";return y;};
const inspector=new Session();inspector.connect();const post=(method,params={})=>new Promise((res,rej)=>inspector.post(method,params,(error,value)=>error?rej(error):res(value)));
await post("Profiler.enable");
async function projectionCount(fn){await post("Profiler.startPreciseCoverage",{callCount:true,detailed:false});try{fn();const {result}=await post("Profiler.takePreciseCoverage");return result.filter(s=>s.url.endsWith("/src/memory/history.ts")).flatMap(s=>s.functions).filter(f=>f.functionName==="historyView").reduce((n,f)=>n+f.ranges[0].count,0);}finally{await post("Profiler.stopPreciseCoverage");}}
const med=a=>[...a].sort((a,b)=>a-b)[Math.floor(a.length/2)];
for(const count of [2,25,100,199]){
 const m=fixture().memory;m.scope.repositories=Array.from({length:count},(_,i)=>"github.com:"+(101+i));let h=migrateV1(JSON.stringify(m));
 for(let i=0;i<Math.min(count,12)*2;i++){const index=i%Math.min(count,12),repository=m.scope.repositories[index],clock=new Date(Date.parse(at)+i*60000).toISOString(),fixture=mock(),transport=async url=>{const result=await fixture.transport(url.replace("/repositories/"+repository.slice(11),"/repositories/101"));if(result.body?.id===101)result.body={...result.body,id:Number(repository.slice(11)),full_name:"demo/"+(index===0?"alpha":"repo"+index)};return result;};const b=await collectIntelligence({scope:[repository],revision,at:clock},transport);h=appendBatch(h,b,revision,revision,clock);}
 const age=86400000,q={kind:"overview",at:later,maxAgeMs:age,limit:20},p={format:1,classification:"private",host:"Other",revision,profile:"project",subjects:[r],at:later,maxAgeMs:age,limit:20},f={runtime:true,sourceRead:true,stage:true,writePort:false,active:true};
 const workloads={history:a=>a.history(h,revision,later,age,"private"),overview:a=>a.query(h,revision,q),adoption:a=>stable(a.adopt(h,revision,p,"unknown",f)),rich:a=>a.rich(h,revision,later,age,"private"),dashboard:a=>a.dash(h,revision,later,age,"private",at),planning:a=>a.plan(h,{scope:m.scope.repositories,at:later,maxAgeMs:age},m.scope.repositories)};
 for(const [name,fn] of Object.entries(workloads)){let expected;try{expected=fn(old);}catch(e){assert.throws(()=>fn(next),{message:e.message});console.log("RT_ERF_LIMIT "+JSON.stringify({count,name,error:e.message}));continue;}assert.deepEqual(fn(next),expected,name+" parity");const baseline_projections=await projectionCount(()=>fn(old)),candidate_projections=await projectionCount(()=>fn(next));assert.ok(baseline_projections>0&&candidate_projections>0);const samples={baseline:[],candidate:[],baselineHeap:[],candidateHeap:[]};for(let i=0;i<3;i++){for(const [label,a] of (i%2?[["candidate",next],["baseline",old]]:[["baseline",old],["candidate",next]])){const heap=process.memoryUsage().heapUsed,t=performance.now();const result=fn(a);samples[label].push(performance.now()-t);samples[label+"Heap"].push(process.memoryUsage().heapUsed-heap);assert.equal(hash(result),hash(expected));}}console.log("RT_ERF_BENCH "+JSON.stringify({repositories:count,subjects:count+1,scanned:Math.min(count,12),batches:h.batches.length,workload:name,baseline_projections,candidate_projections,baseline_ms:med(samples.baseline),candidate_ms:med(samples.candidate),baseline_heap_delta:med(samples.baselineHeap),candidate_heap_delta:med(samples.candidateHeap),output_bytes:Buffer.byteLength(JSON.stringify(expected)),parity:true}));}
 const options={scope:[r],at:later,maxAgeMs:0,force:true};const a=mock(),b=mock(),x=await old.stage(h,revision,options,m.scope.repositories,a.transport),y=await next.stage(h,revision,options,m.scope.repositories,b.transport);assert.deepEqual(x,y);assert.deepEqual(a.calls,b.calls);console.log("RT_ERF_SYNC "+JSON.stringify({repositories:count,requests:a.calls.length,reused:x.reused.length,parity:true}));
}
await post("Profiler.disable");inspector.disconnect();
// Compare original and refined semantics on advanced memory, confirmed membership,
// conflicting decisions, blockers, handoffs and pending-recovery states.
const h3=await stateV3(),age=86400000,facilities={runtime:true,sourceRead:true,stage:true,writePort:true,active:true};
let queryCases=0,adoptionCases=0,exportCases=0;
for(const pending of ["none","not_applied","conflict","unknown"]){
 for(const kind of QUERY_KINDS){
  const q={kind,at:end,maxAgeMs:age,limit:3,...(kind==="project"?{subjects:[id(2)]}:kind==="compare"?{subjects:[r,id(2)]}:{}),...(["activity","accomplishments","briefing"].includes(kind)?{since}:{})};
  assert.deepEqual(next.query(h3,revision,q,pending),old.query(h3,revision,q,pending),kind+" "+pending);queryCases++;
 }
 for(const profile of CONTEXT_PROFILES){
  const p={format:1,classification:"private",host:"Other",revision,profile,at:end,maxAgeMs:age,limit:3,...(["project","assignment","continuation"].includes(profile)?{subjects:[r]}:{})};
  assert.deepEqual(stable(next.adopt(h3,revision,p,pending,facilities)),stable(old.adopt(h3,revision,p,pending,facilities)),profile+" "+pending);adoptionCases++;
 }
 assert.deepEqual(next.dash(h3,revision,end,age,"private",since,pending),old.dash(h3,revision,end,age,"private",since,pending));exportCases++;
 assert.deepEqual(next.rich(h3,revision,end,age,"private",pending),old.rich(h3,revision,end,age,"private",pending));exportCases++;
}
console.log("RT_ERF_ADVANCED_PARITY "+JSON.stringify({queryCases,adoptionCases,exportCases,total:queryCases+adoptionCases+exportCases,parity:true}));

