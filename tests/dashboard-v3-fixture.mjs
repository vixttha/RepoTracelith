import {fixture,id,r,r2,t0} from "./dashboard-fixture.mjs";
import {mock,request,revision,at,later} from "./intelligence-fixture.mjs";
import {collectIntelligence} from "../src/intelligence/collector.ts";
import {migrateV1,migrateAdvanced,appendAdvanced,appendBatch} from "../src/memory/history.ts";
import {exportDashboard} from "../src/dashboard/v3-export.ts";
export {id,r,r2,revision,at,later};
export const end="2026-02-03T00:00:00.000Z",since="2026-01-01T00:00:00.000Z";
export async function stateV3(){
 const m=fixture().memory;m.projects.push({id:id(3),title:"<img src=x onerror=alert(1)>"});const subject={kind:"repository",id:r};
 m.decisions.push({id:id(40),subject,field:"membership",value:id(2),actor:"owner",status:"accepted",at:t0,approval_reference:"synthetic",rationale:"synthetic",supersedes:[]});
 m.relationships.push({...m.relationships[0],id:id(41),status:"owner_confirmed",decision:id(40),proposal:id(20)});
 let h=appendBatch(migrateV1(JSON.stringify(m)),await collectIntelligence(request(),mock().transport),revision,revision,at);
 h=migrateAdvanced(JSON.stringify(h),revision,revision,at);
 h=appendBatch(h,await collectIntelligence(request({at:later}),mock({head:"d".repeat(40)}).transport),revision,revision,later);
 const rec=(n,kind,detail,extra={})=>({id:id(n),kind,subject,key:kind,title:"Synthetic "+kind,body:"Synthetic development context",actor:"agent",status:"recorded",occurred_at:at,recorded_at:later,source:{kind:"external",reference:"synthetic note"},supersedes:[],related:[],detail,...extra});
 const branch="refs/heads/checkpoint/v0.0.1.4",rows=[rec(101,"knowledge",{topic:"architecture"},{body:"<img src=x onerror=alert(1)>"}),rec(102,"requirement",{criterion:"Preserve history"},{status:"accepted",actor:"owner"}),rec(103,"decision",{rationale:"Keep evidence",alternatives:["Separate database"]},{status:"accepted",actor:"owner"}),rec(104,"approval",{scope:"Synthetic branch",approval_reference:"SYNTHETIC_PRIVATE_SENTINEL"},{actor:"owner"}),rec(105,"work",{version:"v0.0.1.4",branch,verification:"unverified"},{status:"in_progress"}),rec(106,"blocker",{work_id:id(105),resolution:null}),rec(107,"checkpoint",{version:"v0.0.1.4",branch,baseline:revision,commit:revision,phase:"Worker",next_action:"Continue synthetic assignment",completed:[],remaining:[id(105)],verification:"unverified"}),rec(108,"handoff",{checkpoint_id:id(107),next_action:"Resume synthetic"}),rec(109,"decision",{rationale:"Competing decision",alternatives:[]},{actor:"owner",status:"accepted"}),rec(110,"knowledge",{topic:"revised architecture"},{recorded_at:end,supersedes:[id(101)],related:[id(102)]})];
 for(const x of rows)h=appendAdvanced(h,x,revision,revision);return h;
}
export async function demoV3(pending="none"){return exportDashboard(await stateV3(),revision,end,86400000,"private",since,pending).json;}
