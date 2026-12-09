import productMetadata from "../../package.json" with {type:"json"};
import { readHistory,historyView,searchHistory,validateHistory } from "../memory/history.ts";
import type { History } from "../memory/history.ts";
import { digest,time } from "../intelligence/collector.ts";
import {deepResult} from "./deep.ts";
import {advancedResult} from "../memory/advanced.ts";
type Target={installationId:string;repository:string;ref:string};
type Pending="none"|"not_applied"|"conflict"|"unknown";
type Readback={repository:string;ref:string;revision:string;memory:string;grant:{target:Target;read:boolean;scope:string[];reference:string};pending:Pending};
export type IntelligenceHost={read:(target:Target)=>Promise<Readback>};
export const QUERY_KINDS=Object.freeze(["overview","project","development","work","compare","resume","advice","briefing","activity","accomplishments","continuity","decisions","focus","memory_search","memory_history","checkpoint","handoff"] as const);
export type Query={kind:typeof QUERY_KINDS[number];subjects?:string[];at:string;maxAgeMs:number;limit?:number;search?:string;since?:string};
const sha=/^[a-f0-9]{40}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/,rid=/^github\.com:[1-9][0-9]{0,19}$/;
const lane=["Head","Worker","Validate","Internal Auditor","Head"];
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const same=(a:unknown,b:unknown)=>digest(a)===digest(b);
const allowedPending=["none","not_applied","conflict","unknown"];
const hostMatrix=["ChatGPT.com","Codex","Claude Code","other"].map(name=>({name,status:"unqualified",read:"host-native authorized canonical JSON",write:"unavailable in this interface",natural_language:"host maps intent to structured query"}));
function check(ok:unknown,msg:string):asserts ok{if(!ok)throw Error(msg);}
function bounded<T>(rows:T[],limit:number){return {total:rows.length,items:rows.slice(0,limit),truncated:rows.length>limit};}
function references(group:any){return (group?.records??[]).map((r:any)=>({id:r.id,kind:"owner_decision",at:r.at,stale:r.stale}));}
function ownerPriority(groups:any[]){const g=groups.find(x=>x.key.endsWith(":priority"));return g?{conflict:g.conflict,records:g.records.map((r:any)=>({id:r.id,value:r.value,at:r.at,stale:r.stale})),classification:"owner_decision"}:null;}
const priorityRank=(p:any)=>{const rank=new Map([["high",0],["medium",1],["low",2]]);return p&&!p.conflict&&p.records.length&&p.records.every((r:any)=>r.value===p.records[0].value)?rank.get(p.records[0].value)??3:3;};
function summarize(p:any){
  const res=(kind:string)=>p.resources.find((r:any)=>r.kind===kind);
  const release=res("release"),tag=res("tag"),branch=res("branch"),issues=res("issue"),pull=res("pull");
  const observed=(r:any)=>{const distinct=new Map<string,any>();for(const e of r.current){const k=digest([e.key,e.data,e.event_at]);const prior=distinct.get(k);if(prior)prior.corroboration.push(e.evidence);else distinct.set(k,{key:e.key,data:e.data,evidence:e.evidence,corroboration:[],stale:e.stale});}return [...distinct.values()];};
  const coverage=p.resources.map((r:any)=>({kind:r.kind,coverage:r.coverage,last_complete:r.last_complete,last_complete_receipts:r.last_complete_receipts,latest_attempt:r.latest_attempt,stale:r.stale,conflict:r.conflict}));
  const reliable=(r:any)=>r.last_complete!==null&&!r.stale&&!r.conflict&&r.coverage.every((c:any)=>c.status==="complete");
  return {id:p.repository,label:p.label,registered:p.registered,owner_priority:ownerPriority(p.owner),owner_lifecycle:p.owner.find((g:any)=>g.key.endsWith(":lifecycle"))??null,coverage,
    purpose:observed(res("indicator")).filter((e:any)=>e.key==="README.md"),
    technologies:observed(res("indicator")).filter((e:any)=>e.key!=="README.md"&&e.key!=="VERSION"),
    version_evidence:{branches:observed(branch),tags:observed(tag),releases:observed(release).map((e:any)=>({...e,interpretation:e.data.draft?"draft":e.data.prerelease?"prerelease":"published_release"})),version_files:observed(res("indicator")).filter((e:any)=>e.key==="VERSION"),recorded_development:p.development,assertion:"No inferred current production version."},
    work:{issues:observed(issues),pulls:observed(pull),open_issues:reliable(issues)?new Set(issues.current.filter((e:any)=>e.data.state==="open").map((e:any)=>e.key)).size:null,open_pulls:reliable(pull)?new Set(pull.current.filter((e:any)=>e.data.state==="open").map((e:any)=>e.key)).size:null,explicit_blockers:[],blocker_limit:"No structured blocker declaration in the source contract; open work is not a confirmed blocker."},
    partial_evidence:p.resources.flatMap((r:any)=>r.partial)};
}
function suggestions(view:ReturnType<typeof historyView>,profiles:any[],pending:Pending){
  if(pending!=="none")return [{kind:"reconcile_pending",subject:"installation",reason:"Pending operation state is "+pending,evidence:[],uncertainty:"Host-declared recovery state; verify exact readback before further effects.",status:"suggestion",priority:0}];
  const out:any[]=[];
  for(const p of profiles){
    const owner=p.owner_priority;
    if(owner?.conflict)out.push({kind:"reconcile_owner_priority",subject:p.id,reason:"Conflicting owner priority records",evidence:owner.records.map((r:any)=>({id:r.id,kind:"owner_decision",at:r.at})),uncertainty:"No priority selected.",status:"suggestion",priority:1});
    for(const c of p.coverage){
      const receipts=c.coverage.filter((x:any)=>x.batch_id).map((x:any)=>({id:x.batch_id,kind:"collection_receipt",at:x.observed_at,resource:c.kind,status:x.status}));
      if(c.conflict)out.push({kind:"reconcile_evidence",subject:p.id,resource:c.kind,reason:"Conflicting resource evidence",evidence:receipts,uncertainty:"No single current value asserted.",status:"suggestion",priority:2});
      else if(c.stale||c.coverage.some((x:any)=>x.status!=="complete"))out.push({kind:"refresh_evidence",subject:p.id,resource:c.kind,reason:c.stale?"Last complete scan is stale":"Resource coverage incomplete or unknown",evidence:receipts,uncertainty:receipts.length?"Current source state not established.":"Speculative until a collection receipt exists.",status:"suggestion",priority:4});
    }
    // A disputed collection is not a reliable source of open-work advice.
    const conflicted=new Set(p.coverage.filter((c:any)=>c.conflict).map((c:any)=>c.kind));
    for(const [kind,items] of [["issue",p.work.issues],["pull",p.work.pulls]] as const){
      if(conflicted.has(kind))continue;
      for(const e of items.filter((e:any)=>e.data.state==="open"))out.push({kind:"review_open_work",subject:p.id,reason:"Review recorded open work item "+e.data.number,evidence:[e.evidence,...e.corroboration],uncertainty:e.stale?"Record is stale; verify current work.":"Open status does not establish blocker or owner assignment.",status:"suggestion",priority:3});
    }
  }
  for(const d of view.dependencies.filter(x=>profiles.some(p=>p.id===x.source)))out.push({kind:"review_dependency",subject:d.source,target:d.target,reason:d.reason,evidence:d.evidence,uncertainty:"Proposed dependency; not a confirmed prerequisite or blocker.",status:"suggestion",priority:3});
  const rank=new Map(profiles.map(p=>[p.id,priorityRank(p.owner_priority)]));
  return out.sort((a,b)=>a.priority===1||b.priority===1?a.priority-b.priority:(rank.get(a.subject)??3)-(rank.get(b.subject)??3)||a.priority-b.priority||cmp(a.subject+":"+a.kind+":"+(a.resource??"")+":"+digest(a),b.subject+":"+b.kind+":"+(b.resource??"")+":"+digest(b)));
}
export function queryIntelligence(history:History,revision:string,query:Query,pending:Pending="none"){return evaluateQuery(history,revision,query,pending);}
/** Snapshot confined to one synchronous read operation; no global cache or caller-supplied projection. */
export function createIntelligenceContext(history:History,revision:string,at:string,age:number,pending:Pending="none"){
 // Validate the original before cloning: structuredClone can drop non-JSON fields.
 const view=historyView(history,revision,at,age,"private"),snapshot=structuredClone(history);
 const get=()=>view;
 return Object.freeze({projection:()=>structuredClone(get()),query:(q:Query)=>{const request=structuredClone(q);check(request.at===at&&request.maxAgeMs===age,"query context clock mismatch");return evaluateQuery(snapshot,revision,request,pending,get);}});
}
function evaluateQuery(history:History,revision:string,query:Query,pending:Pending,projection?:()=>ReturnType<typeof historyView>){
  const q=structuredClone(query),limit=q.limit??50;
  check(QUERY_KINDS.includes(q.kind)&&sha.test(revision)&&time(q.at)&&Number.isSafeInteger(q.maxAgeMs)&&q.maxAgeMs>=0&&Number.isInteger(limit)&&limit>=1&&limit<=200&&allowedPending.includes(pending),"invalid intelligence query");
  check(q.since===undefined||(["briefing","activity","accomplishments"].includes(q.kind)&&time(q.since)&&q.since<=q.at),"invalid briefing window");
  if(q.kind==="memory_search")check(q.search===undefined||(typeof q.search==="string"&&q.search.length<=200),"invalid memory search");
  const v=projection?projection():historyView(history,revision,q.at,q.maxAgeMs,"private"),ids=q.subjects??[];
  check(Array.isArray(ids)&&ids.length<=200&&new Set(ids).size===ids.length&&ids.every(id=>v.profiles.some(p=>p.repository===id)||v.projects.some(p=>p.id===id)),"unknown or duplicate subject");
  const chosenProjects=v.projects.filter(p=>ids.includes(p.id)),repoIds=new Set([...ids.filter(id=>rid.test(id)),...chosenProjects.flatMap(p=>p.confirmed_members)]);
  const all=v.profiles.filter(p=>!ids.length||repoIds.has(p.repository)),profiles=["overview","memory_search","memory_history","checkpoint","handoff"].includes(q.kind)?[]:all.map(summarize);
  const projectRows=v.projects.filter(p=>!ids.length||ids.includes(p.id));
  const advice=["overview","project","development","compare","memory_search","memory_history","checkpoint","handoff"].includes(q.kind)?[]:suggestions(v,profiles,pending);
  let result:any;
  switch(q.kind){
    case "overview":{const search=q.search===undefined?null:searchHistory({...v,profiles:all},q.search,limit);const matches=search?.rows??all;const total=search?.total??all.length;result={repositories:{total,items:matches.slice(0,limit).map(p=>({id:p.repository,label:p.label,registered:p.registered,identity_evidence:p.resources.find((r:any)=>r.kind==="repository").current.map((e:any)=>({id:e.evidence.id,batch_id:e.evidence.batch_id,observed_at:e.evidence.observed_at,source:e.evidence.source,stale:e.stale})),owner_priority:ownerPriority(p.owner),unknown_resources:p.resources.filter((r:any)=>r.coverage.some((c:any)=>c.status!=="complete")).map((r:any)=>r.kind)})),truncated:total>limit},projects:bounded(projectRows,limit)};break;}
    case "project":check(ids.length===1&&chosenProjects.length===1,"one project required");result={project:chosenProjects[0],members:bounded(profiles,limit),dependencies:bounded(v.dependencies.filter(d=>repoIds.has(d.source)),limit),membership_note:"Only confirmed memberships aggregate facts; proposals remain separate."};break;
    case "development":result={repositories:bounded(profiles.map(p=>({id:p.id,label:p.label,version_evidence:p.version_evidence,coverage:p.coverage})),limit)};break;
    case "work":result={repositories:bounded(profiles.map(p=>({id:p.id,label:p.label,work:p.work,coverage:p.coverage})),limit),suggestions:bounded(advice,limit)};break;
    case "compare":{check(ids.length>=2,"at least two subjects required");const rows=ids.map(id=>{const ps=rid.test(id)?profiles.filter(p=>p.id===id):profiles.filter(p=>v.projects.find(x=>x.id===id)?.confirmed_members.includes(p.id));const reliable=ps.length>0&&ps.every(p=>p.work.open_issues!==null&&p.work.open_pulls!==null);return {id,repositories:ps.map(p=>p.id),open_issues:reliable?ps.reduce((n,p)=>n+p.work.open_issues,0):null,open_pulls:reliable?ps.reduce((n,p)=>n+p.work.open_pulls,0):null,comparable:reliable};});result={subjects:bounded(rows,limit),comparable:rows.every(r=>r.comparable),ranking:null,reason:"Counts alone do not rank progress or productivity."};break;}
    case "resume":{const timeline=v.timeline.filter(x=>!ids.length||(x.kind==="evidence"?repoIds.has(x.record.repository):x.record.subject?ids.includes(x.record.subject.id)||repoIds.has(x.record.subject.id):x.kind==="operations"&&x.record.scope?.some((r:string)=>repoIds.has(r))));result={pending,latest_events:bounded([...timeline].reverse(),limit),owner_priorities:bounded(profiles.map(p=>({id:p.id,priority:p.owner_priority})),limit),suggestions:bounded(advice,limit)};break;}
    case "briefing":{
      const since=q.since??new Date(Math.max(-8640000000000000,Date.parse(q.at)-86400000)).toISOString();
      const events=v.timeline.filter(e=>e.at>=since&&(!ids.length||(e.kind==="evidence"?repoIds.has(e.record.repository):e.record.subject?ids.includes(e.record.subject.id)||repoIds.has(e.record.subject.id):e.kind==="operations"&&e.record.scope?.some((r:string)=>repoIds.has(r)))));
      const counts={fresh:0,stale:0,incomplete:0,conflict:0};
      const rows=profiles.map(p=>{const resources={fresh:0,stale:0,incomplete:0,conflict:0};for(const c of p.coverage){const state=c.conflict?"conflict":c.coverage.some((x:any)=>x.status!=="complete")||!c.last_complete?"incomplete":c.stale?"stale":"fresh";resources[state]++;counts[state]++;}
        return {id:p.id,label:p.label,owner_priority:p.owner_priority,resources,open_issues:p.work.open_issues,open_pulls:p.work.open_pulls};});
      result={window:{since,at:q.at,basis:"recorded observation or event clock, not inferred work completed"},coverage:counts,repositories:bounded(rows,limit),projects:bounded(projectRows.map(p=>({id:p.id,title:p.title,confirmed_members:p.confirmed_members.length,proposals:p.proposals.length})),limit),recent_events:bounded([...events].reverse(),limit),suggestions:bounded(advice,limit),pending,ranking:null};break;}
    case "activity":case "accomplishments":case "continuity":case "decisions":case "focus":result=deepResult(history,v,q,profiles,projectRows,advice,pending);break;
    case "memory_search":case "memory_history":case "checkpoint":case "handoff":{
      const subjects=new Set([...all.map(p=>p.repository),...projectRows.map(p=>p.id)]);
      result=advancedResult(history,revision,q,subjects,pending);
      if(q.kind==="memory_history")result.membership=bounded(v.graph.edges.filter(e=>e.kind==="member_of"&&e.decision&&e.decision.at<=q.at&&(subjects.has(e.source.slice(11))||subjects.has(e.target.slice(8)))).map(e=>({repository:e.source.slice(11),project:e.target.slice(8),decision:e.decision,status:e.status,relationship_id:e.id,ingestion_time:"unknown"})),limit);
      break;
    }
    case "advice":result={owner_priorities:bounded([...profiles.map(p=>({id:p.id,priority:p.owner_priority})),...projectRows.map(p=>({id:p.id,priority:ownerPriority(p.owner)}))],limit),suggestions:bounded(advice,limit)};break;
  }
  if(history.schema_version===3&&["continuity","decisions","focus"].includes(q.kind)){
    result.advanced_memory=advancedResult(history,revision,{...q,kind:q.kind==="decisions"?"memory_history":"checkpoint"},new Set([...all.map(p=>p.repository),...projectRows.map(p=>p.id)]),pending);
    if(q.kind==="focus"&&pending==="none"){
      const groups=result.advanced_memory.active_blockers,items=groups.items.map(g=>({kind:"review_recorded_blocker",subject:g.records.items[0].subject.id,reason:"Review explicitly recorded blocker or disputed resolution",evidence:g.records.items.map(r=>({id:r.id,kind:"memory_record",at:r.recorded_at})),evidence_total:g.records.total,evidence_truncated:g.records.truncated,uncertainty:"Recorded blocker, not independently verified",status:"suggestion",priority:1}));
      const previous=result.suggestions;result.suggestions={total:previous.total+groups.total,items:[...items,...previous.items].slice(0,limit),truncated:previous.total+groups.total>limit};
    }
  }
  const packet={classification:"private",schema_version:history.schema_version,revision,installation_id:v.installation_id,generated_at:q.at,query:q.kind,pending,phases:[...lane],host_qualification:"unqualified",capabilities:{structured_query:true,read_only:true,write:false,live_authentication:false,hosts:hostMatrix},result,limitations:[...v.limitations,"Evidence is recorded, not independently verified provider truth.","No actual LLM or automatic source writes."]};
  check(Buffer.byteLength(JSON.stringify(packet))<=8*1024*1024,"context packet exceeds budget; narrow query");return structuredClone(packet);
}
export async function openIntelligence(host:IntelligenceHost,target:Target,expectedRevision:string){
  const bound=structuredClone(target);check(uuid.test(bound.installationId)&&rid.test(bound.repository)&&bound.ref.startsWith("refs/heads/")&&sha.test(expectedRevision)&&typeof host?.read==="function","invalid intelligence binding");
  async function read(){
    let r:Readback;try{r=await host.read(structuredClone(bound));}catch{throw Error("host read unavailable");}
    check(r&&r.repository===bound.repository&&r.ref===bound.ref&&r.revision===expectedRevision&&r.grant?.read===true&&same(r.grant.target,bound)&&typeof r.grant.reference==="string"&&r.grant.reference.trim()&&allowedPending.includes(r.pending),"host authority or revision denied");
    const h=readHistory(r.memory),m=h.legacy;check(m.installation.id===bound.installationId&&m.installation.repository===bound.repository&&m.installation.ref===bound.ref&&m.installation.visibility==="private"&&Array.isArray(r.grant.scope)&&same([...r.grant.scope].sort(),[...m.scope.repositories].sort()),"private installation or full-read scope mismatch");
    return {h,pending:r.pending,digest:digest(h)};
  }
  const initial=await read();let busy=false;
  return {query:async(q:Query)=>{const request=structuredClone(q);check(!busy,"single lane busy");busy=true;try{const r=await read();check(r.digest===initial.digest,"stale readback; reopen");return queryIntelligence(r.h,expectedRevision,request,r.pending);}finally{busy=false;}}};
}

/** Transport-neutral read-only request. A host label is not authentication. */
export type PortableQuery={format:1;classification:"private";host:string;revision:string;query:Query};
export function parsePortableQuery(input:unknown):PortableQuery{
  const p=structuredClone(input) as PortableQuery;
  check(p&&typeof p==="object"&&!Array.isArray(p)&&Object.keys(p).length===5&&["format","classification","host","revision","query"].every(k=>Object.hasOwn(p,k))&&p.format===1&&p.classification==="private"&&typeof p.host==="string"&&/^[A-Za-z0-9 ._-]{1,80}$/.test(p.host)&&typeof p.revision==="string"&&sha.test(p.revision),"invalid portable query");
  check(p.query&&typeof p.query==="object"&&!Array.isArray(p.query)&&Object.keys(p.query).every(k=>["kind","subjects","at","maxAgeMs","limit","search","since"].includes(k)),"invalid portable query fields");
  const q=p.query;
  check(Object.hasOwn(q,"kind")&&Object.hasOwn(q,"at")&&Object.hasOwn(q,"maxAgeMs")&&QUERY_KINDS.includes(q.kind)&&time(q.at)&&Number.isSafeInteger(q.maxAgeMs)&&q.maxAgeMs>=0,"invalid portable query values");
  check(!Object.hasOwn(q,"limit")||(Number.isInteger(q.limit)&&q.limit!>=1&&q.limit!<=200),"invalid portable limit");
  check(!Object.hasOwn(q,"subjects")||(Array.isArray(q.subjects)&&q.subjects.length<=200&&new Set(q.subjects).size===q.subjects.length&&q.subjects.every(s=>typeof s==="string"&&(rid.test(s)||uuid.test(s)))),"invalid portable subjects");
  check(!Object.hasOwn(q,"search")||(["overview","memory_search"].includes(q.kind)&&typeof q.search==="string"&&q.search.length<=200),"invalid portable search");
  check(!Object.hasOwn(q,"since")||(["briefing","activity","accomplishments"].includes(q.kind)&&time(q.since)&&q.since!<=q.at),"invalid portable window");
  return p;
}

export const ADOPTION_HOSTS=Object.freeze(["ChatGPT.com","Codex","Claude Code","Gemini","Antigravity","Other"] as const);
export const CONTEXT_PROFILES=Object.freeze(["orientation","portfolio","project","assignment","continuation","recovery"] as const);
export type ContextProfile=typeof CONTEXT_PROFILES[number];
const adoptionModes=["documentation","connector","runtime","trusted_integration"] as const;
const packetMax=8*1024*1024;
export type AdoptionRequest={format:1;classification:"private";host:string;revision:string;profile:ContextProfile;at:string;maxAgeMs:number;subjects?:string[];limit?:number;maxBytes?:number};
const exactKeys=(x:unknown,required:string[],optional:string[]=[])=>!!x&&typeof x==="object"&&!Array.isArray(x)&&required.every(k=>Object.hasOwn(x,k))&&Object.keys(x).every(k=>required.includes(k)||optional.includes(k));
export function parseAdoptionRequest(input:unknown):AdoptionRequest{
 const p=structuredClone(input) as AdoptionRequest;
 check(exactKeys(p,["format","classification","host","revision","profile","at","maxAgeMs"],["subjects","limit","maxBytes"])&&p.format===1&&p.classification==="private"&&CONTEXT_PROFILES.includes(p.profile),"invalid adoption request");
 check(typeof p.host==="string"&&p.host.trim().length>0,"invalid adoption host label");
 const q=parsePortableQuery({format:1,classification:"private",host:p.host,revision:p.revision,query:{kind:"overview",at:p.at,maxAgeMs:p.maxAgeMs,...(Object.hasOwn(p,"subjects")?{subjects:p.subjects}:{}),...(Object.hasOwn(p,"limit")?{limit:p.limit}:{})}});
 check(!Object.hasOwn(p,"maxBytes")||Number.isSafeInteger(p.maxBytes)&&p.maxBytes!>=4096&&p.maxBytes!<=packetMax,"invalid adoption byte budget");
 check(["assignment","continuation","project"].includes(p.profile)?q.query.subjects?.length===1:["orientation","recovery"].includes(p.profile)?!Object.hasOwn(p,"subjects"):!Object.hasOwn(p,"subjects")||!!q.query.subjects?.length,"invalid profile subjects");
 return p;
}
/** Public discovery is declarative and does not read an installation or attest a host. */
export function adoptionDiscovery(){
 return {format:1,product:"RepoTracelith",product_version:productMetadata.product_version,development_revision:productMetadata.development_revision??null,canonical_path:"state/memory.json",canonical_ref:"refs/heads/RepoTracelith",source_pin:"verify package manifest or exact source checkout",hosts:ADOPTION_HOSTS.map(name=>({name,qualification:"unqualified"})),modes:[...adoptionModes],profiles:[...CONTEXT_PROFILES],queries:[...QUERY_KINDS],authority:"none",mandatory_cli:false,mandatory_mcp:false};
}
/** Facilities are supplied only by a bound runtime, not by the portable request or a host label. */
export type AdoptionFacilities={runtime:boolean;sourceRead:boolean;stage:boolean;writePort:boolean;active:boolean};
export function adoptionContext(history:History,revision:string,input:unknown,pending:Pending,facilities:AdoptionFacilities){
 const p=parseAdoptionRequest(input);
 check(p.revision===revision&&allowedPending.includes(pending),"stale adoption revision or pending state");
 check(exactKeys(facilities,["runtime","sourceRead","stage","writePort","active"])&&Object.values(facilities).every(v=>typeof v==="boolean"),"invalid host facilities");
 const f=structuredClone(facilities),limit=p.limit??20,budget=p.maxBytes??262144;
 validateHistory(history);const m=history.legacy;
 check(m.installation.ref==="refs/heads/RepoTracelith","adoption requires canonical installation ref");
 const active=["initialized","active"].includes(m.installation.lifecycle);
 check(f.active===active,"host lifecycle mismatch");
 const context=f.runtime&&p.profile!=="orientation"?createIntelligenceContext(history,revision,p.at,p.maxAgeMs,pending):null;
 // Validate selected subjects against the same dated projection, without materializing a query packet.
 if(p.subjects?.length){const v=context?context.projection():historyView(history,revision,p.at,p.maxAgeMs,"private");const known=new Set([...v.profiles.map(x=>x.repository),...v.projects.map(x=>x.id)]);check(p.subjects.every(x=>known.has(x)),"unknown adoption subject");}
 const q=(kind:Query["kind"])=>context!.query({kind,at:p.at,maxAgeMs:p.maxAgeMs,limit,...(p.subjects?{subjects:p.subjects}:{})});
 const mode=f.runtime?(f.writePort?"trusted_integration":"runtime"):"connector";
 const base={format:1,classification:"private",host:p.host,host_qualification:"unqualified",profile:p.profile,revision,generated_at:p.at,installation:{id:m.installation.id,repository:m.installation.repository,ref:m.installation.ref,source_commit:m.installation.source_commit,installed_product_version:m.installation.product_version,lifecycle:m.installation.lifecycle,schema_version:history.schema_version},product:adoptionDiscovery(),mode,capabilities:{canonical_read:true,structured_runtime:f.runtime,source_collection:f.runtime&&f.sourceRead,write_port_present:f.runtime&&f.writePort,write_eligible:f.runtime&&f.writePort&&f.stage&&f.active&&pending==="none",write_authorized:false,continuation_authority:false,recovery_required:pending!=="none"},pending,context_time_basis:"caller_supplied_as_of_not_live_attestation",continuation:p.profile==="continuation"?{next_action:null as string|null,basis:"handoff_only",authority:false}:null,subjects:p.subjects??[],limit,max_bytes:budget,sections:[] as {query:string;result:unknown;limitations:string[]}[],omitted:[] as {query:string;reason:string}[],limitations:["Host label and facilities are not independent authentication evidence.","Context is recorded evidence, not a live source or execution authorization.","Use the existing explicitly authorized write and recovery methods; this interface is read-only.","Source pin is recorded provenance; verify the runtime distribution independently."]};
 const requested:Query["kind"][]=p.profile==="orientation"?[]:p.profile==="portfolio"?["overview","briefing"]:p.profile==="project"?(p.subjects![0].startsWith("github.com:")?["overview","development","work"]:["project","development","work"]):p.profile==="assignment"?["work","decisions","memory_search"]:p.profile==="continuation"?["handoff","continuity","resume"]:["focus"];
 // Connector-only interpretation cannot claim execution of the structured query engine.
 if(!f.runtime){base.omitted=requested.map(query=>({query,reason:"runtime_unavailable"}));}
 else for(const kind of requested){
  let packet;try{packet=q(kind);}catch(e){if(e instanceof Error&&e.message==="context packet exceeds budget; narrow query"){base.omitted.push({query:kind,reason:"query_budget"});continue;}throw e;}
  const section={query:kind,result:packet.result,limitations:packet.limitations};
  if(p.profile==="continuation"&&kind==="continuity"){const a=section.result.advanced_memory;if(a){a.next_action=null;a.continuation_authority=false;}section.limitations=[...section.limitations,"For this context profile only the handoff section can supply a recorded next-action suggestion; checkpoint-only fallback is suppressed."]; }
  base.sections.push(section);
  if(kind==="handoff"&&base.continuation&&typeof packet.result.next_action==="string")base.continuation.next_action=packet.result.next_action;
  // Reserve bounded space for the remaining omission descriptions.
  if(Buffer.byteLength(JSON.stringify(base))+requested.length*160>budget){base.sections.pop();if(kind==="handoff"&&base.continuation)base.continuation.next_action=null;base.omitted.push({query:kind,reason:"context_budget"});}
 }
 check(Buffer.byteLength(JSON.stringify(base))<=budget,"adoption context exceeds budget");
 return base;
}
