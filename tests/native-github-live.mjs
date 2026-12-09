// Authenticated read-only smoke on the public product repository; no adopter data or mutations.
import assert from "node:assert/strict";
import {collectIntelligence,nativeSourceTransport} from "../src/intelligence/collector.ts";
const token=process.env.RT_NATIVE_TOKEN,repo="github.com:"+process.env.GITHUB_REPOSITORY_ID,revision=process.env.GITHUB_SHA;
assert.ok(token&&/^github\.com:[1-9][0-9]+$/.test(repo)&&/^[a-f0-9]{40}$/.test(revision),"runner identity unavailable");
const b=await collectIntelligence({scope:[repo],revision,at:new Date().toISOString(),resources:["repository","branch","tag","release","issue","pull","tree","indicator"],maxPages:20,maxRequests:100},nativeSourceTransport(token,[repo]));
assert.equal(b.records.find(e=>e.kind==="repository")?.data.visibility,"public","public product smoke only");
for(const kind of ["repository","branch","tag","release","issue","pull","tree","indicator"])assert.equal(b.coverage.find(c=>c.kind===kind)?.status,"complete","native coverage: "+kind);
assert.ok(b.records.some(e=>e.kind==="branch"));assert.ok(b.records.some(e=>e.kind==="tree"));
console.log("RT_NATIVE_RECEIPT "+JSON.stringify({source:revision,authentication:"runner_token",scope:"public_product_only",read_only:true,resources:b.coverage.map(c=>({kind:c.kind,status:c.status})),requests:b.requests}));

import {initialMemory} from "../src/installation/core.ts";
import {stageAutomation} from "../src/synchronization/core.ts";
// Disposable in-process private-shaped genesis; only public source data, no remote writes.
const syntheticId=repo==="github.com:999999999999"?"github.com:999999999998":"github.com:999999999999";
const genesis=initialMemory({repository:syntheticId,sourceRepository:repo,sourceCommit:revision,scope:[repo],approvalReference:"synthetic CI",schemaVersion:3}).memory;
const clock=new Date().toISOString(),policy={startAt:clock,repositories:[{repository:repo,tier:"active"}],maxRequests:100,maxPages:20};
const first=await stageAutomation(genesis,revision,policy,{mode:"scheduled",at:clock},[repo],nativeSourceTransport(token,[repo]));
assert.equal(first.batch.coverage.length,8);assert.ok(first.batch.coverage.every(c=>c.status==="complete"));
const repeat=await stageAutomation(first.next,revision,policy,{mode:"scheduled",at:clock},[repo],()=>{throw Error("duplicate must not collect");});
assert.equal(repeat.batch,null);assert.deepEqual(repeat.next,first.next);
console.log("RT_APS_RECEIPT "+JSON.stringify({source:revision,scope:"public_product_only",mode:"scheduled",resources:first.batch.coverage.length,requests:first.batch.requests,duplicate_requests:0,remote_writes:0}));
