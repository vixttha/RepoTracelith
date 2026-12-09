// Derived, private intelligence over the existing validated history. No new persistence.
import {digest,evidenceKey} from "../intelligence/collector.ts";
import type {Batch,Evidence,Kind,Coverage} from "../intelligence/collector.ts";
import type {History,historyView} from "../memory/history.ts";
type View=ReturnType<typeof historyView>;
type Scan={batch:Batch;coverage:Coverage;records:Evidence[];ingested_at:string};
type Loc={id:string;batch_id:string;observed_at:string;source:string;event_at:string|null;repository:string};
type Event={id:string;subject:string;kind:string;key:string;at:string;clock:"observation"|"provider"|"record";observed_at:string|null;event_at:string|null;before:Loc[];after:Loc[];receipts:string[];record_ids:string[];detail:Record<string,unknown>};
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const order=(a:Event,b:Event)=>cmp(b.at,a.at)||cmp(a.id,b.id);
const bounded=<T>(rows:T[],limit:number)=>({total:rows.length,items:rows.slice(0,limit),truncated:rows.length>limit});
const key=(r:any)=>r.subject.kind+":"+r.subject.id+":"+r.field;
const loc=(b:Batch,e:Evidence):Loc=>({id:digest([b.id,evidenceKey(e)]),batch_id:b.id,observed_at:b.observed_at,source:e.source,event_at:e.event_at,repository:e.repository});
const unique=<T>(xs:T[])=>[...new Set(xs)];
const resourceKinds=new Set<Kind>(["repository","branch","tag","release","issue","pull"]);
type State={record:Evidence;locs:Loc[]};
type Frame={clock:string;receipts:string[];records:Map<string,State>};
function classify(old:Evidence,next:Evidence){
 if(digest(old.data)===digest(next.data))return null;
 if(next.kind==="branch")return old.data.commit!==next.data.commit?"branch_moved":"branch_metadata_changed";
 if(next.kind==="tag")return old.data.commit!==next.data.commit?"tag_moved":"tag_metadata_changed";
 if(next.kind==="issue")return old.data.state!==next.data.state?(next.data.state==="closed"?"issue_closed_observed":"issue_reopened_observed"):"issue_metadata_changed";
 if(next.kind==="pull")return old.data.state!==next.data.state?(next.data.state==="closed"?"pull_closed_observed":"pull_reopened_observed"):"pull_metadata_changed";
 return next.kind+"_metadata_changed";
}
function collectEvents(h:History,v:View,repoIds:Set<string>,subjectIds:Set<string>,since:string,at:string){
 const indexed=new Map<string,Map<string,Scan[]>>();
 const events:Event[]=[],gaps:any[]=[];
 const emit=(x:Omit<Event,"id">)=>{events.push({...x,id:digest([x.subject,x.kind,x.key,x.clock,x.at,x.detail])});};
 for(const item of h.batches){
  const b=item.batch;if(item.ingested_at>at||b.observed_at>at)continue;
  const records=new Map<string,Evidence[]>();for(const e of b.records){const k=e.repository+":"+e.kind;if(!records.has(k))records.set(k,[]);records.get(k)!.push(e);}
  for(const c of b.coverage){if(!repoIds.has(c.repository)||!resourceKinds.has(c.kind))continue;const k=c.repository+":"+c.kind;
   if(!indexed.has(k))indexed.set(k,new Map());const times=indexed.get(k)!;if(!times.has(b.observed_at))times.set(b.observed_at,[]);
   times.get(b.observed_at)!.push({batch:b,coverage:c,records:records.get(k)??[],ingested_at:item.ingested_at});
  }
 }
 // Provider events are unique by resource identity, not scan count or updated_at.
 // A later incompatible report cannot silently pick a winning timestamp.
 const provider=new Map<string,{event:Omit<Event,"id">;disputed:boolean}>();
 const claims=new Map<string,{record:Evidence;locator:Loc;ambiguous:boolean}[]>();
 const providerFact=(e:Evidence):{kind:string;at:string}|null=>{
  if(e.kind==="pull"&&e.data.state==="closed"&&e.data.merge_evidence==="reported_merged"&&typeof e.data.merged_at==="string")return {kind:"reported_merge",at:e.data.merged_at};
  if(e.kind==="release"&&!e.data.draft&&typeof e.data.published_at==="string")return {kind:e.data.prerelease?"reported_prerelease":"reported_release",at:e.data.published_at};
  return null;
 };
 const corroborate=(p:{event:Omit<Event,"id">;disputed:boolean},e:Evidence,locs:Loc[],receipts:string[],ambiguous=false)=>{
  const fact=providerFact(e);if(ambiguous||!fact||p.event.kind!==fact.kind||p.event.at!==fact.at)p.disputed=true;
  p.event.after.push(...locs);p.event.receipts=unique([...p.event.receipts,...receipts]);
 };
 for(const [group,times] of [...indexed].sort(([a],[b])=>cmp(a,b))){
  let prior:Frame|undefined,disputedBaseline=false;
  for(const [clock,scans] of [...times].sort(([a],[b])=>cmp(a,b))){
   const ordered=[...scans].sort((a,b)=>cmp(a.batch.id,b.batch.id)),complete=ordered.filter(s=>s.coverage.status==="complete"),receipts=ordered.map(s=>s.batch.id);
   const sample=ordered[0].coverage;
   const signatures=complete.map(s=>digest([...s.records].sort((a,b)=>cmp(a.key,b.key))));
   const variants=new Map<string,Set<string>>();
   for(const s of ordered)for(const e of s.records){if(!variants.has(e.key))variants.set(e.key,new Set());variants.get(e.key)!.add(digest([e.data,e.event_at]));}
   const conflict=new Set(signatures).size>1||[...variants.values()].some(x=>x.size>1)||ordered.some(s=>s.coverage.error==="conflict");
   for(const s of ordered)for(const e of s.records)if(e.kind==="pull"||e.kind==="release"){
    const k=evidenceKey(e);if(!claims.has(k))claims.set(k,[]);claims.get(k)!.push({record:e,locator:loc(s.batch,e),ambiguous:conflict});
   }
   // A partial receipt, even alongside a complete receipt at this clock, is not a clean frame.
   if(conflict||!complete.length||ordered.some(s=>s.coverage.status!=="complete")){
    if(clock>since)gaps.push({subject:sample.repository,resource:sample.kind,observed_at:clock,status:conflict?"conflict":"incomplete",receipts});
    // Do not bridge disputed clocks as if an unambiguous transition occurred.
    if(conflict){prior=undefined;disputedBaseline=true;}
    for(const s of ordered)for(const e of s.records){const p=provider.get(evidenceKey(e));if(p){const f=providerFact(e);if(conflict||!f||f.kind!==p.event.kind||f.at!==p.event.at)corroborate(p,e,[loc(s.batch,e)],[s.batch.id],conflict);}}
    continue;
   }
   const current:Frame={clock,receipts,records:new Map()};
   for(const s of complete)for(const e of s.records){const old=current.records.get(e.key);if(old)old.locs.push(loc(s.batch,e));else current.records.set(e.key,{record:e,locs:[loc(s.batch,e)]});}
   for(const [k,state] of current.records){
    const e=state.record,before=prior?.records.get(k);
    const kind=before?classify(before.record,e):prior?"newly_observed":disputedBaseline?"baseline_reestablished":"first_observation";
    if(kind&&clock>since)emit({subject:e.repository,kind,key:k,at:clock,clock:"observation",observed_at:clock,event_at:e.event_at,before:before?.locs??[],after:state.locs,receipts:unique([...(prior?.receipts??[]),...receipts]),record_ids:[],detail:{resource:e.kind,previous_complete_at:prior?.clock??null,before:before?.record.data??null,after:e.data,interpretation:"observed state, not exact change time"}});
    const pk=evidenceKey(e),existing=provider.get(pk);
    const fact=providerFact(e);
    if(existing)corroborate(existing,e,state.locs,receipts,!!fact&&fact.at>clock);
    else if(fact&&fact.at<=clock)provider.set(pk,{disputed:false,event:{subject:e.repository,kind:fact.kind,key:k,at:fact.at,clock:"provider",observed_at:clock,event_at:fact.at,before:[],after:[...state.locs],receipts:[...receipts],record_ids:[],detail:{resource:e.kind,provider_record:e.data,interpretation:"provider-reported event, not independently verified"}}});
    else if(fact&&clock>since)gaps.push({subject:e.repository,resource:e.kind,observed_at:clock,status:"invalid_provider_event_clock",receipts,key:k,evidence:state.locs});
   }
   if(prior&&clock>since)for(const [k,state] of prior.records)if(!current.records.has(k))emit({subject:state.record.repository,kind:"not_observed_in_complete_scan",key:k,at:clock,clock:"observation",observed_at:clock,event_at:null,before:state.locs,after:[],receipts:unique([...prior.receipts,...receipts]),record_ids:[],detail:{resource:state.record.kind,previous_complete_at:prior.clock,interpretation:"absence in complete scan, not confirmed deletion"}});
   prior=current;disputedBaseline=false;
  }
 }
 for(const [k,p] of provider){
  const event=p.event,related=claims.get(k)??[];
  const clocks=new Set([event.at]),observed=new Map(event.after.map(l=>[l.id,l]));
  for(const c of related){
   const f=providerFact(c.record);
   if(f)clocks.add(f.at);
   // An open PR or draft before the event is normal. A competing positive
   // event claim, or a negative report at/after the event, is not.
   if((f&&(f.at!==event.at||f.kind!==event.kind||f.at>c.locator.observed_at||c.ambiguous))||(!f&&c.locator.observed_at>=event.at)){
    p.disputed=true;observed.set(c.locator.id,c.locator);
   }
  }
  if(![...clocks].some(t=>t>since&&t<=at))continue;
  if(p.disputed){
   const evidence=[...observed.values()].sort((a,b)=>cmp(a.observed_at,b.observed_at)||cmp(a.id,b.id));
   gaps.push({subject:event.subject,resource:event.detail.resource,observed_at:evidence.at(-1)?.observed_at??event.observed_at,status:"disputed_provider_event",receipts:unique([...event.receipts,...evidence.map(e=>e.batch_id)]).sort(cmp),key:event.key,evidence,reported_event_clocks:[...clocks].sort(cmp)});
  }else emit(event);
 }
 for(const e of v.timeline){
  if(e.at<=since||e.at>at||!["development","decisions"].includes(e.kind))continue;
  const d=e.record;if(!subjectIds.has(d.subject.id))continue;
  const kind=e.kind==="decisions"?(d.status==="accepted"?"accepted_decision":"proposed_decision"):"recorded_"+d.kind+"_"+d.status;
  emit({subject:d.subject.id,kind,key:d.id,at:e.at,clock:"record",observed_at:null,event_at:null,before:[],after:[],receipts:[],record_ids:[d.id],detail:e.kind==="decisions"?{field:d.field,value:d.value,actor:d.actor,status:d.status,supersedes:d.supersedes}:{kind:d.kind,status:d.status,actor:d.actor,version:d.version??null,commit:d.commit??null,ref:d.ref??null,source:d.source??null,supersedes:d.supersedes}});
 }
 return {events:events.sort(order),gaps:gaps.sort((a,b)=>cmp(b.observed_at,a.observed_at)||cmp(digest(a),digest(b)))};
}
function decisions(v:View,ids:Set<string>,limit:number){
 const all=v.timeline.filter(e=>e.kind==="decisions"&&ids.has(e.record.subject.id)).map(e=>e.record);
 const accepted=all.filter(d=>d.status==="accepted"),replaced=new Set(accepted.flatMap(d=>d.supersedes));
 const proposed=all.filter(d=>d.status==="proposed"),replacedProposals=new Set(all.flatMap(d=>d.supersedes));
 const current=accepted.filter(d=>!replaced.has(d.id)),groups=new Map<string,any[]>();
 for(const d of current){const k=key(d);if(!groups.has(k))groups.set(k,[]);groups.get(k)!.push(d);}
 const ordered=(rows:any[])=>[...rows].sort((a,b)=>cmp(b.at,a.at)||cmp(a.id,b.id));
 const record=(d:any)=>({id:d.id,subject:d.subject,field:d.field,value:d.value,actor:d.actor,status:d.status,at:d.at,rationale:d.rationale,supersedes:d.supersedes});
 return {current:bounded([...groups].sort(([a],[b])=>cmp(a,b)).map(([k,rows])=>({key:k,conflict:new Set(rows.map(d=>digest(d.value))).size>1,records:bounded(ordered(rows).map(record),limit)})),limit),superseded:bounded(ordered(accepted.filter(d=>replaced.has(d.id))).map(record),limit),proposals:bounded(ordered(proposed).map(d=>({...record(d),superseded:replacedProposals.has(d.id)})),limit),fields:["lifecycle","priority","membership"],limitation:"General architectural approvals and conversation decisions are not represented."};
}
const meaningful=(e:Event)=>!["first_observation","baseline_reestablished","not_observed_in_complete_scan","newly_observed","proposed_decision"].includes(e.kind)&&!e.kind.endsWith("_proposed")&&!e.kind.endsWith("_unknown");
function counts(events:Event[]){
 const by_kind:Record<string,number>={};for(const e of events)by_kind[e.kind]=(by_kind[e.kind]??0)+1;
 return {repositories_with_recorded_changes:new Set(events.filter(e=>e.subject.startsWith("github.com:")&&meaningful(e)).map(e=>e.subject)).size,reported_merges:by_kind.reported_merge??0,reported_releases:by_kind.reported_release??0,reported_prereleases:by_kind.reported_prerelease??0,observed_issue_closures:by_kind.issue_closed_observed??0,accepted_decisions:by_kind.accepted_decision??0,recorded_delivered_milestones:events.filter(e=>e.clock==="record"&&e.kind.endsWith("_delivered")).length,recorded_released_milestones:by_kind.recorded_release_released??0,by_kind};
}
export function deepResult(h:History,v:View,q:{kind:string;at:string;since?:string;limit?:number},profiles:any[],projects:any[],advice:any[],pending:string){
 const limit=q.limit??50,repoIds=new Set<string>(profiles.map(p=>p.id)),subjectIds=new Set<string>([...repoIds,...projects.map(p=>p.id)]);
 const since=q.since??new Date(Math.max(-8640000000000000,Date.parse(q.at)-86400000)).toISOString();
 const decisionData=()=>decisions(v,subjectIds,limit);
 const coverage=profiles.map(p=>({subject:p.id,resources:bounded(p.coverage,limit)}));
 const context=()=>{
  const rows=[...profiles.map(p=>({id:p.id,label:p.label,kind:"repository",owner:p.owner_priority,work:p.work,coverage:p.coverage,members:[]})),...projects.map(p=>({id:p.id,label:p.title,kind:"project",owner:p.owner.find((g:any)=>g.key.endsWith(":priority"))??null,work:null,coverage:[],members:unique<string>(p.confirmed_members).filter(id=>repoIds.has(id))}))];
  const development=new Map<string,any[]>();for(const e of v.timeline)if(e.kind==="development"&&subjectIds.has(e.record.subject.id)){const id=e.record.subject.id;if(!development.has(id))development.set(id,[]);development.get(id)!.push(e.record);}
  return rows.map(p=>{
   const ds=development.get(p.id)??[];
   const replaced=new Set(ds.flatMap(d=>d.supersedes)),current=ds.filter(d=>!replaced.has(d.id));
   const checkpoints=current.filter(d=>d.kind==="checkpoint"),clock=checkpoints.map(d=>d.at).sort(cmp).at(-1)??null;
   const latest=checkpoints.filter(d=>d.at===clock).sort((a,b)=>cmp(a.id,b.id));
   const conflict=new Set(checkpoints.map(d=>digest([d.status,d.version??null,d.commit??null,d.ref??null,d.source??null]))).size>1;
   const work=p.work?[...p.work.issues.map(e=>({...e,resource:"issue"})),...p.work.pulls.map(e=>({...e,resource:"pull"}))].filter(e=>e.data.state==="open"&&!p.coverage.some(c=>c.kind===e.resource&&c.conflict)):[];
   return {id:p.id,label:p.label,kind:p.kind,confirmed_members:bounded(p.members,limit),work_scope:p.kind==="project"?"project records only; inspect confirmed repository subjects for member work and coverage":"repository records",owner_priority:p.owner,checkpoint:conflict?null:latest[0]??null,checkpoint_state:conflict?"conflict":latest.length?"recorded":"unknown",checkpoint_candidates:bounded(checkpoints.sort((a,b)=>cmp(b.at,a.at)||cmp(a.id,b.id)),limit),milestones:bounded(ds.filter(d=>["delivered","released"].includes(d.status)).sort((a,b)=>cmp(b.at,a.at)||cmp(a.id,b.id)).map(d=>({...d,superseded:replaced.has(d.id),interpretation:"recorded milestone, not independent verification"})),limit),unfinished:bounded(work,limit),proposed_development:bounded(current.filter(d=>d.status==="proposed").sort((a,b)=>cmp(b.at,a.at)||cmp(a.id,b.id)),limit),coverage:bounded(p.coverage,limit),confirmed_blockers:[],blocker_limit:"No structured blocker declaration; open items do not establish blockers.",exact_next_coding_task:null};
  });
 };
 if(q.kind==="decisions")return decisionData();
 if(q.kind==="continuity")return {subjects:bounded(context(),limit),decisions:decisionData(),suggestions:bounded(advice,limit),pending,limitation:"Project membership is as of query time; no inferred exact last task."};
 if(q.kind==="focus"){
  if(pending!=="none")return {suggestions:bounded(advice,limit),pending,ranking:null};
  const rows=context(),byId=new Map(rows.map(p=>[p.id,p])),extra:any[]=[];
  for(const p of rows){
   if(p.checkpoint_state==="conflict")extra.push({kind:"reconcile_checkpoint",subject:p.id,reason:"Conflicting current checkpoint records",evidence:p.checkpoint_candidates.items.map(d=>({id:d.id,kind:"development",at:d.at})),evidence_total:p.checkpoint_candidates.total,evidence_truncated:p.checkpoint_candidates.truncated,uncertainty:"No checkpoint selected.",status:"suggestion",priority:1});
   else if(p.checkpoint&&["proposed","observed"].includes(p.checkpoint.status))extra.push({kind:"review_checkpoint",subject:p.id,reason:"Review last recorded checkpoint before continuing",evidence:[{id:p.checkpoint.id,kind:"development",at:p.checkpoint.at}],uncertainty:"Recorded checkpoint is not proof of unfinished implementation.",status:"suggestion",priority:3});
   if(p.kind==="project"&&p.owner_priority?.conflict)extra.push({kind:"reconcile_owner_priority",subject:p.id,reason:"Conflicting project priority records",evidence:p.owner_priority.records.map(d=>({id:d.id,kind:"owner_decision",at:d.at})),uncertainty:"No project priority selected.",status:"suggestion",priority:1});
  }
  for(const p of [...v.profiles.filter(p=>repoIds.has(p.repository)),...v.projects.filter(p=>subjectIds.has(p.id))])for(const g of p.owner.filter(g=>g.conflict&&!g.key.endsWith(":priority")))extra.push({kind:"reconcile_owner_decision",subject:p.repository??p.id,field:g.key.split(":").at(-1),reason:"Conflicting accepted owner decisions",evidence:g.records.map(d=>({id:d.id,kind:"owner_decision",at:d.at})),uncertainty:"No applicable value selected.",status:"suggestion",priority:1});
  const rank=(p:any)=>{const g=p?.owner_priority,values=g?.records?.map(r=>r.value)??[];return !g?.conflict&&values.length&&values.every(x=>x===values[0])?({high:0,medium:1,low:2}[values[0]]??3):3;};
  const suggestions=[...advice,...extra].map(a=>({...a,owner_priority:byId.get(a.subject)?.owner_priority??null})).sort((a,b)=>a.priority===1||b.priority===1?a.priority-b.priority||cmp(digest(a),digest(b)):rank(byId.get(a.subject))-rank(byId.get(b.subject))||a.priority-b.priority||cmp(digest(a),digest(b)));
  return {suggestions:bounded(suggestions,limit),owner_priorities:bounded(rows.map(p=>({id:p.id,priority:p.owner_priority})),limit),pending,ranking:null,ordering:"Reconcile owner/checkpoint conflicts first; then explicit subject priority and action category. Project priority is not inherited by repositories."};
 }
 const {events,gaps}=collectEvents(h,v,repoIds,subjectIds,since,q.at);
 const selectedEvents=q.kind==="accomplishments"?events.filter(meaningful):events;
 const bySubject=new Map<string,Event[]>();for(const e of selectedEvents){if(!bySubject.has(e.subject))bySubject.set(e.subject,[]);bySubject.get(e.subject)!.push(e);}
 const projectRows=projects.map(p=>{const members=unique<string>(p.confirmed_members).filter(id=>repoIds.has(id));return {id:p.id,title:p.title,members:bounded(members,limit),counts:counts([p.id,...members].flatMap(id=>bySubject.get(id)??[]))};});
 const repositoryRows=profiles.map(p=>({id:p.id,label:p.label,counts:counts(bySubject.get(p.id)??[]),owner_priority:p.owner_priority}));
 const window={since,at:q.at,interval:"(since, at]",membership:"as_of_query_time",coverage:"recorded evidence only; provider event clocks and observation clocks are distinct"};
 return {window,counts:counts(selectedEvents),repositories:bounded(repositoryRows,limit),projects:bounded(projectRows,limit),events:bounded(selectedEvents,limit),uncertain_collections:bounded(gaps,limit),coverage:bounded(coverage,limit),limitations:["Categories are not additive measures of completed work; provider events and recorded milestones may describe the same work.","No commit counts, exact branch movement times, deleted-ref assertions or inferred production version.","Project totals use current confirmed membership, not historical attribution. Missing coverage is not zero activity."]};
}
