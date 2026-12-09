import {createHash} from "node:crypto";
import {digest,time,safe,evidenceKey} from "../intelligence/collector.ts";
export const MEMORY_MAX=8*1024*1024;
export const MEMORY_KINDS=["knowledge","requirement","decision","approval","work","blocker","checkpoint","handoff"] as const;
export type MemoryKind=typeof MEMORY_KINDS[number];
type Subject={kind:"repository"|"project";id:string};
type Source={kind:"record"|"evidence"|"external";reference:string};
export type MemoryRecord={id:string;kind:MemoryKind;subject:Subject;key:string;title:string;body:string;actor:"owner"|"agent"|"provider";status:string;occurred_at:string;recorded_at:string;source:Source;supersedes:string[];related:string[];detail:Record<string,unknown>};
export type AdvancedFields={migration:{from:1|2;revision:string;sha256:string;at:string}|null;records:MemoryRecord[]};
const sha=/^[a-f0-9]{40}$/,hex=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const exact=(x:any,ks:string[])=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const check=(v:unknown,m:string)=>{if(!v)throw Error(m);};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
export const rawDigest=(s:string)=>createHash("sha256").update(s).digest("hex");
export const bytes=(x:unknown)=>Buffer.byteLength(JSON.stringify(x));
const statuses:Record<MemoryKind,string[]>={knowledge:["recorded","withdrawn"],requirement:["proposed","accepted","rejected","withdrawn"],decision:["proposed","accepted","rejected","withdrawn"],approval:["recorded","withdrawn"],work:["planned","in_progress","blocked","completed","deferred","canceled"],blocker:["recorded","resolved","disputed"],checkpoint:["recorded","withdrawn"],handoff:["recorded","withdrawn"]};
const subjectKey=(r:MemoryRecord)=>r.subject.kind+":"+r.subject.id;
const groupKey=(r:MemoryRecord)=>subjectKey(r)+":"+r.kind+":"+r.key;
const stringList=(v:any,max=200)=>Array.isArray(v)&&v.length<=max&&new Set(v).size===v.length&&v.every(x=>typeof x==="string"&&uuid.test(x));
const text=(v:any,n=4000)=>safe(v,n);
const ref=(v:any)=>typeof v==="string"&&/^refs\/heads\/[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(v)&&!v.includes("..")&&!v.includes("//")&&!v.endsWith(".")&&v.split("/").every(s=>s.length>0&&!s.startsWith(".")&&!s.endsWith(".lock"));
const version=(v:any)=>typeof v==="string"&&/^v[0-9]+(?:\.[0-9]+){2,3}$/.test(v);
const scope=(h:any,s:any)=>exact(s,["kind","id"])&&(s.kind==="repository"?h.legacy.scope.repositories.includes(s.id):s.kind==="project"&&h.legacy.projects.some(p=>p.id===s.id));
function indexEvidence(h:any){
 const map=new Map<string,{subject:Subject;at:string}>();
 const batchTimes=new Map(h.batches.map(i=>[i.batch.id,i.ingested_at]));
 for(const k of ["observations","decisions","development"])for(const r of h.legacy[k]){
  const bridge=k==="observations"&&r.source.reference.startsWith("rt-v2:")?batchTimes.get(r.source.reference.split(":")[1]):undefined;
  map.set(r.id,{subject:r.subject,at:bridge??r.observed_at??r.at});
 }
 for(const item of h.batches)for(const e of item.batch.records)map.set(digest([item.batch.id,evidenceKey(e)]),{subject:{kind:"repository",id:e.repository},at:item.ingested_at});
 return map;
}
function validateDetail(r:MemoryRecord){
 const d=r.detail as any;
 switch(r.kind){
  case "knowledge":check(exact(d,["topic"])&&text(d.topic,200),"invalid knowledge detail");break;
  case "requirement":check(exact(d,["criterion"])&&text(d.criterion,2000),"invalid requirement detail");break;
  case "decision":check(exact(d,["rationale","alternatives"])&&text(d.rationale,2000)&&Array.isArray(d.alternatives)&&d.alternatives.length<=20&&d.alternatives.every(x=>text(x,500)),"invalid decision detail");break;
  case "approval":check(exact(d,["scope","approval_reference"])&&text(d.scope,2000)&&text(d.approval_reference,200)&&r.actor==="owner","invalid historical approval");break;
  case "work":check(exact(d,["version","branch","verification"])&&version(d.version)&&ref(d.branch)&&["unverified","reported","evidence_linked"].includes(d.verification)&&(d.verification==="unverified"||r.status==="completed"),"invalid work detail");break;
  case "blocker":check(exact(d,["work_id","resolution"])&&uuid.test(d.work_id)&&(d.resolution===null||text(d.resolution,2000))&&(r.status!=="resolved"||d.resolution!==null),"invalid blocker detail");break;
  case "checkpoint":check(exact(d,["version","branch","baseline","commit","phase","next_action","completed","remaining","verification"])&&version(d.version)&&ref(d.branch)&&sha.test(d.baseline)&&sha.test(d.commit)&&["Head","Worker","Validate","Internal Auditor"].includes(d.phase)&&text(d.next_action,2000)&&stringList(d.completed)&&stringList(d.remaining)&&!d.completed.some(x=>d.remaining.includes(x))&&["unverified","reported","evidence_linked"].includes(d.verification),"invalid checkpoint detail");break;
  case "handoff":check(exact(d,["checkpoint_id","next_action"])&&uuid.test(d.checkpoint_id)&&text(d.next_action,2000),"invalid handoff detail");break;
 }
 if((r.kind==="decision"||r.kind==="requirement")&&["accepted","rejected","withdrawn"].includes(r.status))check(r.actor==="owner","owner decision record required");
}
export function validateAdvanced(h:any){
 check(exact(h,["schema_version","origin","legacy","batches","migration","records"])&&h.schema_version===3&&bytes(h)<=MEMORY_MAX&&Array.isArray(h.records)&&h.records.length<=10000,"invalid advanced memory envelope");
 const m=h.migration;
 check(m===null||(exact(m,["from","revision","sha256","at"])&&[1,2].includes(m.from)&&typeof m.revision==="string"&&sha.test(m.revision)&&typeof m.sha256==="string"&&hex.test(m.sha256)&&time(m.at)),"invalid migration provenance");
 const original=JSON.parse(h.origin.v1_json);
 const legacyIds=new Set([h.legacy.installation.id,...["repositories","projects","relationships","observations","decisions","development","operations"].flatMap(k=>h.legacy[k].map(r=>r.id))]);
 if(m===null)check(["repositories","projects","relationships","observations","decisions","development","operations"].every(k=>original[k].length===0),"invalid v3 genesis provenance");
 if(m?.from===1)check(m.sha256===h.origin.sha256,"v1 migration digest mismatch");
 const known=new Map<string,MemoryRecord>(),evidence=indexEvidence(h);let last=m?.at??"";
 for(const r of h.records){
  check(exact(r,["id","kind","subject","key","title","body","actor","status","occurred_at","recorded_at","source","supersedes","related","detail"])&&typeof r.id==="string"&&uuid.test(r.id)&&!known.has(r.id)&&!legacyIds.has(r.id)&&!evidence.has(r.id)&&MEMORY_KINDS.includes(r.kind)&&scope(h,r.subject)&&text(r.key,120)&&text(r.title,200)&&text(r.body,4000)&&["owner","agent","provider"].includes(r.actor)&&statuses[r.kind].includes(r.status)&&time(r.occurred_at)&&time(r.recorded_at)&&r.occurred_at<=r.recorded_at&&r.recorded_at>=last&&stringList(r.supersedes)&&stringList(r.related),"invalid advanced record");
  check(exact(r.source,["kind","reference"])&&["record","evidence","external"].includes(r.source.kind)&&text(r.source.reference,500),"invalid memory source");
  validateDetail(r);
  const sameSubject=(s:Subject)=>s.kind===r.subject.kind&&s.id===r.subject.id;
  if(r.source.kind==="record"){const p=known.get(r.source.reference);check(p&&sameSubject(p.subject)&&p.recorded_at<=r.recorded_at,"unknown or unrelated memory source");}
  if(r.source.kind==="evidence"){const e=evidence.get(r.source.reference);check(e&&sameSubject(e.subject)&&e.at<=r.recorded_at,"unknown, future or unrelated evidence");}
  for(const id of [...r.supersedes,...r.related]){const p=known.get(id);check(p&&sameSubject(p.subject),"unknown or unrelated memory relationship");}
  for(const id of r.supersedes){const p=known.get(id)!;check(groupKey(p)===groupKey(r)&&p.recorded_at<r.recorded_at,"invalid supersession");if(p.actor==="owner"&&(["accepted","rejected","withdrawn"].includes(p.status)||p.kind==="approval"))check(r.actor==="owner"&&r.status!=="proposed","proposal cannot supersede owner decision");}
  const d=r.detail as any;
  const typed=(id:string,kind:MemoryKind)=>{const p=known.get(id);check(p&&sameSubject(p.subject)&&p.kind===kind,"invalid typed memory relationship");return p!;};
  if(r.kind==="blocker"){
   const work=typed(d.work_id,"work");
   for(const id of r.supersedes){const p=known.get(id)!;check(groupKey(typed(p.detail.work_id as string,"work"))===groupKey(work),"blocker work identity mismatch");}
  }
  if(r.kind==="handoff")check(typed(d.checkpoint_id,"checkpoint").status==="recorded","handoff requires recorded checkpoint");
  if(r.kind==="checkpoint"){
   const work=(id:string)=>{const p=typed(id,"work");check(p.detail.version===d.version&&p.detail.branch===d.branch,"checkpoint assignment mismatch");return p;};
   for(const id of d.completed)check(work(id).status==="completed","checkpoint completion mismatch");
   for(const id of d.remaining)check(!["completed","canceled"].includes(work(id).status),"checkpoint remaining mismatch");
  }
  if(d.verification==="evidence_linked")check(r.source.kind==="evidence","linked verification evidence required");
  known.set(r.id,r);last=r.recorded_at;
 }
}
export function advancedView(h:any,ids:Set<string>,at:string){
 const rows:MemoryRecord[]=h.schema_version===3?h.records.filter(r=>ids.has(r.subject.id)&&r.recorded_at<=at&&r.occurred_at<=at):[];
 const replaced=new Set(rows.flatMap(r=>r.supersedes)),current=rows.filter(r=>!replaced.has(r.id)),groups=new Map<string,MemoryRecord[]>();
 for(const r of current){const k=groupKey(r);if(!groups.has(k))groups.set(k,[]);groups.get(k)!.push(r);}
 const ordered=(rs:MemoryRecord[])=>[...rs].sort((a,b)=>cmp(b.recorded_at,a.recorded_at)||cmp(a.id,b.id));
 return {rows:ordered(rows),current:ordered(current),superseded:ordered(rows.filter(r=>replaced.has(r.id))),groups:[...groups].sort(([a],[b])=>cmp(a,b)).map(([key,records])=>({key,conflict:new Set(records.map(r=>digest([r.status,r.body,r.detail]))).size>1,records:ordered(records)}))};
}
export function capacity(h:any){const used=bytes(h);return {canonical_bytes:used,byte_basis:"compact JSON serialization; raw provider file can be larger",canonical_limit:MEMORY_MAX,github_contents_limit:1024*1024,remaining_bytes:Math.max(0,MEMORY_MAX-used),contents_compatible:used<=1024*1024};}
export function advancedResult(h:any,revision:string,q:any,ids:Set<string>,pending:string){
 const v=advancedView(h,ids,q.at),limit=q.limit??50,bounded=(rows:any[])=>({total:rows.length,items:rows.slice(0,limit),truncated:rows.length>limit});
 const groupRows=(kind:string)=>v.groups.filter(g=>g.records[0].kind===kind).map(g=>({...g,records:bounded(g.records)}));
 const memory={schema_version:h.schema_version,available:h.schema_version===3,capacity:capacity(h),limitation:"Recorded claims and evidence links are not independent verification; stored approvals do not authorize effects."};
 if(q.kind==="memory_search"){
  const terms=(q.search??"").trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows=v.rows.filter(r=>terms.every(t=>JSON.stringify([r.id,r.kind,r.key,r.title,r.body,r.subject,r.status,r.detail]).toLowerCase().includes(t)));
  return {...memory,records:bounded(rows)};
 }
 if(q.kind==="memory_history")return {...memory,records:bounded(v.rows),superseded:bounded(v.superseded),current:bounded(v.groups.map(g=>({...g,records:bounded(g.records)}))),membership_basis:"legacy membership clocks are declared, ingestion unknown"};
 const checkpoints=groupRows("checkpoint"),work=groupRows("work"),blockers=groupRows("blocker"),decisions=groupRows("decision"),approvals=groupRows("approval"),handoffs=groupRows("handoff");
 const currentIds=new Set(v.current.map(r=>r.id)),workConflicts=new Set(v.groups.filter(g=>g.conflict&&g.records[0].kind==="work").flatMap(g=>g.records.map(r=>r.id)));
 const selected=checkpoints.filter(g=>!g.conflict&&g.records.items[0].status==="recorded");
 const staleCheckpoints=selected.filter(g=>{const d=g.records.items[0].detail as any;return [...d.completed,...d.remaining].some(id=>!currentIds.has(id)||workConflicts.has(id));});
 const available=selected.filter(g=>!staleCheckpoints.includes(g));
 const chosen=available.length===1&&selected.length===1?available[0].records.items[0]:null;
 const currentHandoffs=v.groups.filter(g=>g.records[0].kind==="handoff"&&!g.conflict&&g.records[0].status==="recorded"&&chosen&&g.records[0].detail.checkpoint_id===chosen.id);
 const handoffGroups=v.groups.filter(g=>g.records[0].kind==="handoff");
 const staleHandoffs=handoffGroups.filter(g=>g.records.some(r=>r.status==="recorded")&&!currentHandoffs.includes(g));
 const handoffConflict=handoffGroups.some(g=>g.conflict);
 const activeBlockers=v.groups.filter(g=>g.records[0].kind==="blocker"&&(g.conflict||g.records.some(r=>r.status!=="resolved")));
 const openBlockers=activeBlockers.map(g=>({...g,records:bounded(g.records)}));
 return {...memory,revision,pending,checkpoints:bounded(checkpoints),applicable_checkpoints:bounded(available),stale_checkpoints:bounded(staleCheckpoints),applicable_handoffs:bounded(currentHandoffs.map(g=>({...g,records:bounded(g.records)}))),stale_handoffs:bounded(staleHandoffs.map(g=>({...g,records:bounded(g.records)}))),work:bounded(work),blockers:bounded(blockers),active_blockers:bounded(openBlockers),decisions:bounded(decisions),approvals:bounded(approvals),handoffs:bounded(handoffs),next_action:pending==="none"&&activeBlockers.length===0&&checkpoints.length===1&&chosen&&(q.kind!=="handoff"||(!handoffConflict&&staleHandoffs.length===0&&currentHandoffs.length<=1))?(q.kind==="handoff"&&currentHandoffs.length===1?currentHandoffs[0].records[0].detail.next_action:chosen.detail.next_action):null,continuation_authority:false,limitations:["No current execution permission is granted by this packet.","Multiple checkpoint groups or conflicting records require selecting the applicable assignment; absent data stays unknown."]};
}
