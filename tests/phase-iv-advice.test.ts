import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./dashboard-fixture.mjs";
import { mock,request,repo,revision,at,later } from "./intelligence-fixture.mjs";
import { collectIntelligence } from "../src/intelligence/collector.ts";
import { migrateV1,appendBatch,historyView } from "../src/memory/history.ts";
import { queryIntelligence } from "../src/agent/intelligence.ts";
import { exportRich } from "../src/dashboard/export.ts";

async function scan(issueState,pullState){
  const m=mock();
  return collectIntelligence(request(),async url=>{
    const r=await m.transport(url),p=new URL(url).pathname;
    if(p.endsWith("/issues"))return {...r,body:r.body.map(e=>e.pull_request?e:{...e,state:issueState})};
    if(p.endsWith("/pulls"))return {...r,body:r.body.map(e=>({...e,state:pullState}))};
    return r;
  });
}
async function history(issueConflict,pullConflict){
  const h=migrateV1(JSON.stringify(fixture().memory));
  const first=await scan("open","open");
  const initial=appendBatch(h,first,revision,revision,at);
  if(!issueConflict&&!pullConflict)return initial;
  return appendBatch(initial,await scan(issueConflict?"closed":"open",pullConflict?"closed":"open"),revision,revision,at);
}
const q=kind=>({kind,subjects:[repo],at:later,maxAgeMs:86400000,limit:200});
function assertAdvice(items,issueConflict,pullConflict){
  const reconciliation=items.filter(x=>x.kind==="reconcile_evidence").map(x=>x.resource);
  assert.equal(reconciliation.includes("issue"),issueConflict);
  assert.equal(reconciliation.includes("pull"),pullConflict);
  const open=items.filter(x=>x.kind==="review_open_work").map(x=>x.reason);
  assert.equal(open.includes("Review recorded open work item 3"),!issueConflict);
  assert.equal(open.includes("Review recorded open work item 4"),!pullConflict);
  assert.equal(open.length,Number(!issueConflict)+Number(!pullConflict));
}
for(const [label,i,p] of [["issue only",true,false],["pull only",false,true],["both",true,true],["neither",false,false]]){
  test("HARD-004 issue #2 "+label,async()=>{
    const h=await history(i,p);
    const profile=historyView(h,revision,later,86400000,"private").profiles.find(x=>x.repository===repo);
    assert.equal(profile.resources.find(x=>x.kind==="issue").conflict,i);
    assert.equal(profile.resources.find(x=>x.kind==="pull").conflict,p);
    for(const kind of ["work","resume","advice"])assertAdvice(queryIntelligence(h,revision,q(kind)).result.suggestions.items,i,p);
    const work=queryIntelligence(h,revision,q("work")).result.repositories.items[0].work;
    assert.equal(work.open_issues,i?null:1);
    assert.equal(work.open_pulls,p?null:1);
    assert.ok(work.issues.some(x=>x.data.state==="open"));
    assert.ok(work.pulls.some(x=>x.data.state==="open"));
    const snapshot=JSON.parse(JSON.parse(exportRich(h,revision,later,86400000,"private").json).projection);
    const advice=snapshot.views.advice.filter(x=>x.status==="suggestion"&&x.subjects.includes(repo)).map(x=>JSON.parse(x.detail));
    assertAdvice(advice,i,p);
    for(const row of snapshot.views.overview.filter(x=>x.status==="suggestion"&&x.subjects.includes(repo))){
      const a=JSON.parse(row.detail);
      if(a.kind==="review_open_work"){
        assert.ok(!(i&&a.reason.endsWith(" 3")));
        assert.ok(!(p&&a.reason.endsWith(" 4")));
      }
    }
  });
}
test("HARD-004 issue #2 recovery precedence",async()=>{
  const h=await history(true,true);
  for(const kind of ["work","resume","advice"])assert.deepEqual(queryIntelligence(h,revision,q(kind),"conflict").result.suggestions.items.map(x=>x.kind),["reconcile_pending"]);
  const s=JSON.parse(JSON.parse(exportRich(h,revision,later,86400000,"private","conflict").json).projection);
  assert.deepEqual(s.views.advice.filter(x=>x.status==="suggestion").map(x=>JSON.parse(x.detail).kind),["reconcile_pending"]);
});
