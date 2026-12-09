import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {fixture,id,r} from "./dashboard-fixture.mjs";
import {mock,revision,at,later,request} from "./intelligence-fixture.mjs";
import {closureHistory,closureSnapshot,emptySnapshot} from "./phase-iv-closure-fixture.mjs";
import {historyView,migrateV1} from "../src/memory/history.ts";
import {queryIntelligence} from "../src/agent/intelligence.ts";
import {exportRich} from "../src/dashboard/export.ts";
import {parseRich} from "../src/dashboard/rich-model.js";
import {collectIntelligence} from "../src/intelligence/collector.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
test("CLOSE-001 all five relationship states retain textual and evidence parity",async()=>{
 const p=await parseRich(await closureSnapshot(),hash);
 for(const status of ["proposed","observed","owner_confirmed","historical","disputed"]){
  const edges=p.graph.edges.filter(e=>e.status===status);assert.ok(edges.length,status);
  for(const e of edges){const row=p.views.relationships.find(x=>x.id===e.id);assert.equal(row.status,status);const d=JSON.parse(row.detail);assert.ok(d.evidence.length);assert.equal(d.status,status);}
 }
});
test("CLOSE-002 coverage latest attempt and last complete receipts match agent and dashboard",async()=>{
 const h=await closureHistory(),p=await parseRich(await closureSnapshot(),hash);
 const v=historyView(h,revision,later,0,"private").profiles.find(x=>x.repository===r).resources.find(x=>x.kind==="branch");
 const q=queryIntelligence(h,revision,{kind:"development",subjects:[r],at:later,maxAgeMs:0}).result.repositories.items[0].coverage.find(x=>x.kind==="branch");
 const row=p.views.coverage.find(x=>x.id===r+":branch"),d=JSON.parse(row.detail);
 assert.equal(d.latest_attempt,later);assert.equal(d.last_complete,at);assert.equal(d.stale,true);assert.equal(d.coverage[0].error,"rate_limit");
 assert.deepEqual(d.coverage,v.coverage);assert.deepEqual(d.last_complete_receipts,v.last_complete_receipts);
 assert.deepEqual(q.last_complete_receipts,d.last_complete_receipts);assert.equal(q.latest_attempt,d.latest_attempt);
 assert.equal(v.current[0].evidence.batch_id,d.last_complete_receipts[0].batch_id);assert.ok(v.current[0].evidence.source);
 assert.match(row.summary,/Stale evidence/);assert.notEqual(d.coverage[0].batch_id,d.last_complete_receipts[0].batch_id);
});
test("CLOSE-003 recorded development status provenance and supersession",async()=>{
 const h=await closureHistory(),p=await parseRich(await closureSnapshot(),hash);
 const before=JSON.parse(p.views.development.find(x=>x.id==="recorded:"+id(51)).detail),after=JSON.parse(p.views.development.find(x=>x.id==="recorded:"+id(52)).detail);
 assert.equal(before.actor,"agent");assert.equal(before.source,null);assert.equal(before.status,"proposed");
 assert.equal(after.actor,"provider");assert.equal(after.source.reference,"synthetic-release");assert.equal(after.status,"released");assert.deepEqual(after.supersedes,[before.id]);assert.ok(after.at>before.at);
 const d=queryIntelligence(h,revision,{kind:"development",subjects:[r],at:later,maxAgeMs:0}).result.repositories.items[0].version_evidence.recorded_development.find(x=>x.key.endsWith(":release"));
 assert.equal(d.records[0].id,after.id);assert.deepEqual(d.records[0].supersedes,[before.id]);
});
test("CLOSE-004 true empty installation distinct from incomplete or stale",async()=>{
 const e=await parseRich(emptySnapshot(),hash),p=await parseRich(await closureSnapshot(),hash);
 assert.equal(e.scope.length,0);assert.equal(e.views.repositories.length,0);assert.equal(e.views.projects.length,0);assert.equal(e.views.coverage.length,0);
 assert.ok(p.views.coverage.some(x=>x.status==="incomplete"));assert.ok(p.views.coverage.some(x=>x.summary.includes("Stale evidence")));
});
test("CLOSE-005 synthetic credential and private sentinel stay out of exported public build inputs",async()=>{
 const token="ghp_"+"Z".repeat(36),marker=["RT","PRIVATE","CLOSURE","9F21"].join("_");
 const m=fixture().memory;m.scope.authority_reference=marker;
 const h=migrateV1(JSON.stringify(m)),s=exportRich(h,revision,later,0,"private");assert.ok(!s.json.includes(marker));
 assert.throws(()=>exportRich(h,revision,later,0,"public"));
 const bad=structuredClone(m);bad.projects[0].title=token;assert.throws(()=>migrateV1(JSON.stringify(bad)));
 const tr=mock();const batch=await collectIntelligence(request(),async url=>{const x=await tr.transport(url);if(new URL(url).pathname==="/repositories/101")x.body={...x.body,description:token};return x;});
 assert.ok(!JSON.stringify(batch).includes(token));
});

test("CLOSE-006 fresh v2 collection to membership and recovery without legacy scan",async()=>{
 const {initialMemory}=await import("../src/installation/core.ts");
 const {createFixture,target}=await import("./integration-git-fixture.mjs");
 const {openPortfolio}=await import("../src/integration/core.ts");
 const {validateHistory}=await import("../src/memory/history.ts");
 const plan=initialMemory({repository:target.repository,sourceRepository:"github.com:888",sourceCommit:revision,scope:[r,"github.com:102"],approvalReference:"synthetic",installationId:target.installationId,schemaVersion:2});
 const f=createFixture(plan.memory);
 try{
  f.host.intelligenceTransport=mock().transport;
  const a=await openPortfolio(f.host,target);
  assert.equal((await a.sync(f.root,"synthetic",{scope:[r],at,maxAgeMs:0})).status,"committed");
  const before=f.readMemory(f.head());assert.equal(before.legacy.observations.length,0);assert.equal(before.batches.length,1);
  const q=await a.query({kind:"overview",at:later,maxAgeMs:0});
  const evidence=q.result.repositories.items.find(x=>x.id===r).identity_evidence[0];
  assert.equal(evidence.batch_id,before.batches[0].batch.id);
  const change=async x=>assert.equal((await a.metadata(f.head(),"synthetic",x)).status,"committed");
  await change({kind:"register_repository",repository:r});
  await change({kind:"create_project",id:id(70),title:"Fresh v2 grouping"});
  const proposal={kind:"propose_membership",id:id(71),repository:r,project:id(70),evidence:[evidence.id],rationale:"Actual recorded identity evidence",at:later};
  const old=f.head();await assert.rejects(a.metadata(old,"synthetic",{...proposal,evidence:["f".repeat(64)]}));await assert.rejects(a.metadata(old,"synthetic",{...proposal,at:"2026-01-01T00:00:00.000Z"}));assert.equal(f.head(),old);
  f.flags.advance="after";await change(proposal);
  const after=f.readMemory(f.head());assert.equal(after.legacy.observations.length,1);assert.equal(after.legacy.operations.length,1);assert.deepEqual(after.batches,before.batches);assert.equal(after.origin.v1_json,before.origin.v1_json);
  const obs=after.legacy.observations[0];assert.equal(obs.source.reference,"rt-v2:"+evidence.batch_id+":"+evidence.id);assert.equal(after.legacy.relationships[0].evidence[0],obs.id);
  const tampered=structuredClone(after);tampered.legacy.observations[0].value="fictional/forged";assert.throws(()=>validateHistory(tampered));
  f.flags.advance="normal";await change({...proposal,id:id(72)});
  assert.equal(f.readMemory(f.head()).legacy.observations.length,1);
  await change({kind:"accept_membership",proposalId:id(71),decisionId:id(73),relationshipId:id(74),approvalReference:"synthetic",at:later,supersedes:[]});
  const reopened=await openPortfolio(f.host,target),result=await reopened.query({kind:"project",subjects:[id(70)],at:later,maxAgeMs:0});assert.deepEqual(result.result.project.confirmed_members,[r]);
  assert.equal((await reopened.recover()).status,"none");
 }finally{f.cleanup();}
});
