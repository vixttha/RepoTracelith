import test from "node:test";
import assert from "node:assert/strict";
import { fixture,id } from "./dashboard-fixture.mjs";
import { mock,request,repo,repo2,revision,at,later } from "./intelligence-fixture.mjs";
import { collectIntelligence } from "../src/intelligence/collector.ts";
import { migrateV1,appendBatch,historyView } from "../src/memory/history.ts";
import { queryIntelligence,openIntelligence } from "../src/agent/intelligence.ts";
async function state(){const b=await collectIntelligence(request(),mock().transport);return appendBatch(migrateV1(JSON.stringify(fixture().memory)),b,revision,revision,at);}
const query=(kind,subjects=[],extra={})=>({kind,subjects,at:later,maxAgeMs:86400000,...extra});
const run=(h,kind,subjects=[],extra={},pending="none")=>queryIntelligence(h,revision,query(kind,subjects,extra),pending);
const target={installationId:id(1),repository:"github.com:999",ref:"refs/heads/RepoTracelith"};
function host(h){const value={repository:target.repository,ref:target.ref,revision,memory:JSON.stringify(h),grant:{target:structuredClone(target),read:true,scope:[repo,repo2],reference:"synthetic"},pending:"none"};return {value,read:async()=>structuredClone(value)};}
test("ADVIS-001 bounded overview",async()=>{const h=await state(),p=run(h,"overview",[],{limit:1});assert.equal(p.result.repositories.total,2);assert.equal(p.result.repositories.items.length,1);assert.equal(p.result.repositories.truncated,true);assert.throws(()=>run(h,"overview",[],{limit:201}));});
test("ADVIS-002 project context",async()=>{const p=run(await state(),"project",[id(2)]);assert.equal(p.result.members.total,0);assert.equal(p.result.project.proposals.length,1);assert.ok(p.result.project.proposals[0].evidence[0].id);});
test("ADVIS-003 version truth",async()=>{const p=run(await state(),"development",[repo]);const v=p.result.repositories.items[0].version_evidence;assert.ok(v.releases.some(r=>r.interpretation==="draft"));assert.ok(v.releases.some(r=>r.interpretation==="prerelease"));assert.equal(v.assertion,"No inferred current production version.");});
test("ADVIS-004 next actions",async()=>{const p=run(await state(),"advice",[],{maxAgeMs:0});assert.ok(p.result.suggestions.items.some(s=>s.kind==="refresh_evidence"&&s.evidence.length));assert.ok(p.result.suggestions.items.every(s=>s.status==="suggestion"&&s.uncertainty));});
test("ADVIS-005 owner priority",async()=>{const p=run(await state(),"advice",[repo]);assert.equal(p.result.owner_priorities.items[0].priority.records[0].value,"high");assert.ok(p.result.suggestions.items.every(s=>s.status==="suggestion"));});
test("ADVIS-006 blocker uncertainty",async()=>{const p=run(await state(),"work",[repo]);assert.deepEqual(p.result.repositories.items[0].work.explicit_blockers,[]);assert.ok(p.result.repositories.items[0].work.blocker_limit.includes("not a confirmed blocker"));});
test("ADVIS-007 comparison",async()=>{const p=run(await state(),"compare",[repo,repo2]);assert.equal(p.result.comparable,false);assert.equal(p.result.ranking,null);assert.equal(p.result.subjects.items[1].open_issues,null);});
test("ADVIS-008 resume pending",async()=>{const f=host(await state());const a=await openIntelligence(f,target,revision);f.value.pending="conflict";const p=await a.query(query("resume"));assert.equal(p.result.pending,"conflict");assert.deepEqual(p.result.suggestions.items.map(x=>x.kind),["reconcile_pending"]);const b=await openIntelligence(f,target,revision);assert.deepEqual(await b.query(query("resume")),p);});
test("ADVIS-009 host denial and text",async()=>{const h=await state(),f=host(h),a=await openIntelligence(f,target,revision);f.value.grant.read=false;await assert.rejects(a.query(query("overview")));f.value.grant.read=true;f.value.grant.scope=[repo];await assert.rejects(a.query(query("overview")));assert.equal(a.write,undefined);assert.throws(()=>run(h,"execute" as any));});
test("ADVIS-010 deterministic shared view",async()=>{const h=await state(),p=run(h,"overview");assert.deepEqual(p,run(h,"overview"));const v=historyView(h,revision,later,86400000,"private");assert.deepEqual(p.result.repositories.items.map(r=>r.id),v.profiles.map(r=>r.repository));assert.equal(p.capabilities.write,false);assert.equal(p.host_qualification,"unqualified");});
