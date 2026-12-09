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
