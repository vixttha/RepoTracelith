import test from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { fixture } from "./dashboard-fixture.mjs";
import { mock,repo,revision,at,later } from "./intelligence-fixture.mjs";
import { migrateV1,readHistory,historyView } from "../src/memory/history.ts";
import { planRefresh,stageSynchronization } from "../src/synchronization/core.ts";
import { queryIntelligence } from "../src/agent/intelligence.ts";
import { exportRich } from "../src/dashboard/export.ts";
import { parseRich } from "../src/dashboard/rich-model.js";
import { createHash } from "node:crypto";
const hash=s=>createHash("sha256").update(s).digest("hex");
test("HARD-010 bounded synthetic portfolio measurement",async t=>{
  for(const count of [2,25,100]){
    const m=fixture().memory,scope=Array.from({length:count},(_,i)=>"github.com:"+(101+i));
    m.scope.repositories=scope;
    const start=performance.now(),heap=process.memoryUsage().heapUsed;
    const base=migrateV1(JSON.stringify(m)),transport=mock();
    const staged=await stageSynchronization(base,revision,{scope:[repo],at,maxAgeMs:86400000},scope,transport.transport);
    const h=staged.next,serialized=JSON.stringify(h);
    assert.deepEqual(readHistory(serialized),h);
    const plan=planRefresh(h,{scope,at:later,maxAgeMs:86400000,maxRequests:100},scope);
    const q={kind:"overview",at:later,maxAgeMs:86400000,limit:200};
    const packet=queryIntelligence(h,revision,q);
    assert.equal(packet.result.repositories.total,count);
    assert.deepEqual(packet,queryIntelligence(h,revision,q));
    const snapshot=exportRich(h,revision,later,86400000,"private");
    assert.equal((await parseRich(snapshot.json,hash)).metrics[0].value,count);
    assert.ok(staged.batch.requests<=100);assert.ok(plan.maxRequests<=100);
    const bytes=Buffer.byteLength(serialized),exportBytes=Buffer.byteLength(snapshot.json);
    assert.ok(bytes<=8*1024*1024&&exportBytes<=8*1024*1024);
    t.diagnostic(JSON.stringify({repositories:count,fullyScanned:1,memoryBytes:bytes,exportBytes,contentsTransportWithinLimit:bytes<=1024*1024,requests:staged.batch.requests,elapsedMs:Math.round(performance.now()-start),heapDelta:process.memoryUsage().heapUsed-heap}));
  }
});
test("HARD-011 search projection deterministic parity",async()=>{
  const h=migrateV1(JSON.stringify(fixture().memory)),v=historyView(h,revision,later,0,"private");
  for(const search of ["alpha","missing",""]){
    const q={kind:"overview",search,at:later,maxAgeMs:0,limit:1};
    const a=queryIntelligence(h,revision,q),b=queryIntelligence(h,revision,q);
    assert.deepEqual(a,b);assert.ok(a.result.repositories.total<=v.profiles.length);
  }
});
