import test from "node:test";
import assert from "node:assert/strict";
import {openPortfolio} from "../src/integration/core.ts";
import {createFixture,target} from "./integration-git-fixture.mjs";
import {fixture,id,r,r2} from "./dashboard-fixture.mjs";
import {migrateV1,historyView,appendBatch} from "../src/memory/history.ts";
import {queryIntelligence,createIntelligenceContext,QUERY_KINDS,adoptionContext} from "../src/agent/intelligence.ts";
import {collectIntelligence,kinds} from "../src/intelligence/collector.ts";
import {refreshIntervals,planRefresh,stageSynchronization,synchronizationHealth,healthFromProjection} from "../src/synchronization/core.ts";
import {exportDashboard} from "../src/dashboard/v3-export.ts";
import {exportRich} from "../src/dashboard/export.ts";
import {mock,request,at,later,revision} from "./intelligence-fixture.mjs";
const base=()=>migrateV1(JSON.stringify(fixture().memory));
test("ERF-01 operation-local projection preserves all 17 query outputs",async()=>{const h=appendBatch(base(),await collectIntelligence(request(),mock().transport),revision,revision,at),c=createIntelligenceContext(h,revision,later,0);for(const kind of QUERY_KINDS){const q={kind,at:later,maxAgeMs:0,...(kind==="project"?{subjects:[id(2)]}:kind==="compare"?{subjects:[r,r2]}:{})};assert.deepEqual(c.query(q),queryIntelligence(h,revision,q));}});
test("ERF-02 context snapshot and returned values are isolated",()=>{const h=base(),c=createIntelligenceContext(h,revision,later,0),q={kind:"overview",at:later,maxAgeMs:0},expected=c.query(q);h.legacy.projects[0].title="changed";c.projection().profiles.length=0;c.query(q).result.repositories.items.length=0;assert.deepEqual(c.query(q),expected);assert.throws(()=>c.query({...q,at}));assert.throws(()=>c.query({...q,maxAgeMs:1}));});
test("ERF-03 indexed coverage retains tie ordering and partial history",async()=>{const a=await collectIntelligence(request(),mock().transport),b=await collectIntelligence(request({at:later}),mock({rate:true}).transport);let h=appendBatch(base(),a,revision,revision,at);h=appendBatch(h,b,revision,revision,later);const v=historyView(h,revision,later,0,"private");assert.deepEqual(v,historyView(h,revision,later,0,"private"));assert.equal(v.profiles[0].resources.find(x=>x.kind==="branch").last_complete,at);assert.deepEqual(healthFromProjection(v),synchronizationHealth(h,revision,later,0));assert.equal(h.batches.length,2);});
test("ERF-04 immutable constants and prerequisite planning",()=>{assert.throws(()=>kinds.push("fake"));assert.throws(()=>{refreshIntervals.high=0;});const q=planRefresh(base(),{scope:[r],resources:["tree"],at,maxAgeMs:0},[r,r2]);assert.deepEqual(q.selected[0].resources,["repository","branch","tree"]);assert.ok(!q.skipped.some(s=>q.selected[0].resources.includes(s.kind)));});
test("ERF-05 offline dashboard deterministic and canonical input unchanged",()=>{const h=base(),before=JSON.stringify(h);assert.deepEqual(exportRich(h,revision,later,0,"private"),exportRich(h,revision,later,0,"private"));assert.deepEqual(exportDashboard(h,revision,later,0,"private",at),exportDashboard(h,revision,later,0,"private",at));assert.equal(JSON.stringify(h),before);});

test("ERF-06 immutable operation context and projection scope cannot be replaced",()=>{const c=createIntelligenceContext(base(),revision,later,0);assert.throws(()=>{c.projection=()=>({profiles:[]});});assert.equal(c.projection().profiles.length,2);});

test("ERF-07 original non-JSON memory shape is rejected before projection snapshot",()=>{const h=base();Object.defineProperty(h.legacy.projects[0],"hidden",{value:"synthetic",enumerable:false});const q={kind:"overview",at:later,maxAgeMs:0};assert.throws(()=>queryIntelligence(h,revision,q));assert.throws(()=>createIntelligenceContext(h,revision,later,0));assert.throws(()=>exportRich(h,revision,later,0,"private"));});
test("ERF-08 rich readback rejects extra undefined field even if raw digest matches",async()=>{const f=createFixture(base());try{const original=f.host.read;f.host.read=async t=>{const row=await original(t);row.memory.unexpected=undefined;return row;};await assert.rejects(openPortfolio(f.host,target),/invalid history envelope/);assert.equal(f.head(),f.root);}finally{f.cleanup();}});
