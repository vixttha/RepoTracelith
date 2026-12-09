import {fixture,id,r,r2,t0,t1} from "./dashboard-fixture.mjs";
import {mock,request,revision,at,later} from "./intelligence-fixture.mjs";
import {collectIntelligence} from "../src/intelligence/collector.ts";
import {migrateV1,appendBatch} from "../src/memory/history.ts";
import {exportRich} from "../src/dashboard/export.ts";
export async function closureHistory(){
 const m=fixture().memory,subject={kind:"repository",id:r},second={kind:"repository",id:r2};
 m.repositories.push({id:r2});
 for(const n of [3,4,5,6])m.projects.push({id:id(n),title:"Synthetic project "+n});
 m.operations.push({id:id(12),scope:[r2],base_revision:revision,at:t0,outcome:"complete",errors:[]});
 m.observations.push({...m.observations[0],id:id(13),subject:second,source:{repository:r2,kind:"repository",reference:"synthetic second"},scan:id(12),value:"demo/beta"});
 const membership=(n,s,p,when,supersedes=[])=>({id:id(n),subject:s,field:"membership",value:id(p),actor:"owner",status:"accepted",at:when,approval_reference:"synthetic",rationale:"Synthetic membership",supersedes});
 m.decisions.push(membership(31,subject,3,t0),membership(32,subject,4,t1,[id(31)]),membership(33,subject,5,t1,[id(31)]),membership(34,second,6,t1));
 for(const [n,s,p,d,e] of [[21,subject,3,31,10],[22,subject,4,32,10],[23,subject,5,33,10],[24,second,6,34,13]])m.relationships.push({id:id(n),source:s,target:{kind:"project",id:id(p)},kind:"member_of",status:"owner_confirmed",decision:id(d),evidence:[id(e)],rationale:"Synthetic confirmed record"});
 m.relationships.push({id:id(25),source:subject,target:second,kind:"related_to",status:"observed",evidence:[id(10)],rationale:"Synthetic observation"});
 m.development.push({id:id(51),subject,kind:"release",status:"proposed",at:t0,actor:"agent",version:"v1.0.0",supersedes:[]},{id:id(52),subject,kind:"release",status:"released",at:t1,actor:"provider",version:"v1.0.0",commit:revision,source:{repository:r,kind:"release",reference:"synthetic-release"},supersedes:[id(51)]});
 const good=await collectIntelligence(request(),mock().transport),bad=await collectIntelligence(request({at:later}),mock({rate:true}).transport);
 return appendBatch(appendBatch(migrateV1(JSON.stringify(m)),good,revision,revision,at),bad,revision,revision,later);
}
export async function closureSnapshot(){return exportRich(await closureHistory(),revision,later,0,"private").json;}
export function emptySnapshot(){const m=fixture().memory;for(const key of ["repositories","projects","relationships","observations","decisions","development","operations"])m[key]=[];m.scope.repositories=[];return exportRich(migrateV1(JSON.stringify(m)),revision,later,0,"private").json;}
