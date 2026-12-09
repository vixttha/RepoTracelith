import {validateProjection,VIEW_IDS,RICH_MAX} from "./rich-model.js";
export const V3_VIEWS=[...VIEW_IDS,"activity","comparison","memory","continuity"];
const kinds=["knowledge","requirement","decision","approval","work","blocker","checkpoint","handoff"];
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const str=(x,n)=>typeof x==="string"&&x.length<=n;
const clock=x=>typeof x==="string"&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const num=x=>Number.isSafeInteger(x)&&x>=0;
const ok=x=>{if(!x)throw Error("Invalid dashboard 2.0 snapshot");};
export function validateV3(p){
 ok(exact(p,["base","schema_version","window","members","views","activity_totals","focus_total","comparison","memory_available"]));
 validateProjection(p.base);ok([1,2,3].includes(p.schema_version)&&p.memory_available===(p.schema_version===3));
 ok(exact(p.window,["since","at","event_total","event_exported","gap_total","gap_exported"])&&clock(p.window.since)&&p.window.at===p.base.generated_at&&p.window.since<=p.window.at&&["event_total","event_exported","gap_total","gap_exported"].every(k=>num(p.window[k]))&&p.window.event_exported<=p.window.event_total&&p.window.gap_exported<=p.window.gap_total);
 const projects=new Set(p.base.views.projects.map(r=>r.id)),repos=new Set(p.base.scope),subjects=new Set([...projects,...repos]);
 ok(subjects.size<=200&&Array.isArray(p.members)&&p.members.length===projects.size);const seen=new Set();
 for(const m of p.members){ok(exact(m,["project","repositories"])&&projects.has(m.project)&&!seen.has(m.project)&&Array.isArray(m.repositories)&&new Set(m.repositories).size===m.repositories.length&&m.repositories.every(r=>repos.has(r)&&p.base.graph.edges.some(e=>e.kind==="member_of"&&e.status==="owner_confirmed"&&e.source==="repository:"+r&&e.target==="project:"+m.project)));const confirmed=new Set(p.base.graph.edges.filter(e=>e.kind==="member_of"&&e.status==="owner_confirmed"&&e.target==="project:"+m.project).map(e=>e.source.slice(11)));ok(confirmed.size===m.repositories.length&&m.repositories.every(r=>confirmed.has(r)));seen.add(m.project);}
 ok(exact(p.views,["activity","comparison","memory","continuity"]));
 for(const [tab,rows] of Object.entries(p.views)){
  ok(Array.isArray(rows)&&rows.length<=10000);const ids=new Set();
  for(const row of rows){
   ok(exact(row,["id","title","summary","status","subjects","detail","kind","at","links"])&&str(row.id,600)&&row.id.length>0&&!ids.has(row.id)&&str(row.title,500)&&str(row.summary,2000)&&str(row.status,100)&&str(row.detail,65536)&&str(row.kind,100)&&Array.isArray(row.subjects)&&row.subjects.length<=10000&&new Set(row.subjects).size===row.subjects.length&&row.subjects.every(s=>subjects.has(s))&&(row.at===null||clock(row.at)&&row.at<=p.window.at)&&Array.isArray(row.links)&&row.links.length<=1000&&new Set(row.links).size===row.links.length&&row.links.every(s=>str(s,600)));
   if(tab==="memory")ok(kinds.includes(row.kind)&&p.memory_available);
   if(tab==="activity")ok(row.at!==null&&row.at>p.window.since&&["provider","observation","record","uncertainty"].includes(row.kind));
   ids.add(row.id);
  }
 }
 ok(p.window.event_exported<=200&&p.window.gap_exported<=200&&p.views.activity.filter(r=>r.kind!=="uncertainty").length===p.window.event_exported&&p.views.activity.filter(r=>r.kind==="uncertainty").length===p.window.gap_exported);
 ok(exact(p.activity_totals,["reported_merges","reported_releases","reported_prereleases","observed_issue_closures","accepted_decisions","recorded_delivered_milestones","recorded_released_milestones"])&&Object.values(p.activity_totals).every(num)&&num(p.focus_total));
 const suggestions=p.base.views.advice.filter(r=>r.status==="suggestion");ok(suggestions.length<=200&&suggestions.length<=p.focus_total);
 if(p.base.pending!=="none")ok(p.focus_total===1&&suggestions.length===1&&suggestions[0].subjects.length===0&&JSON.parse(suggestions[0].detail).kind==="reconcile_pending");
 ok(Array.isArray(p.comparison)&&p.comparison.length===subjects.size&&p.views.comparison.length===subjects.size);
 const compared=new Set();for(const c of p.comparison){ok(exact(c,["id","label","open_issues","open_pulls","active_blockers","checkpoint","coverage","versions"])&&subjects.has(c.id)&&!compared.has(c.id)&&str(c.label,500)&&["open_issues","open_pulls","active_blockers"].every(k=>c[k]===null||num(c[k]))&&["recorded","conflict","stale","unknown","not_applicable"].includes(c.checkpoint)&&exact(c.coverage,["complete","incomplete","stale","conflict"])&&Object.values(c.coverage).every(num)&&Array.isArray(c.versions)&&c.versions.length<=200&&c.versions.every(v=>str(v,200)));const row=p.views.comparison.find(r=>r.id===c.id);ok(row&&row.subjects.length===1&&row.subjects[0]===c.id&&row.kind==="comparison"&&row.title===c.label&&row.at===null&&JSON.stringify(JSON.parse(row.detail))===JSON.stringify(c));compared.add(c.id);}
 const rels=new Map(p.base.views.relationships.map(r=>[r.id,r]));for(const edge of p.base.graph.edges){const row=rels.get(edge.id);ok(row&&row.status===edge.status&&row.subjects.includes(edge.source.slice(edge.source.indexOf(":")+1))&&row.subjects.includes(edge.target.slice(edge.target.indexOf(":")+1)));}
 for(const row of p.views.continuity.filter(r=>r.kind==="continuity")){const d=JSON.parse(row.detail);ok(row.id==="subject:"+d.subject&&subjects.has(d.subject)&&row.subjects.length===1&&row.subjects[0]===d.subject&&d.pending===p.base.pending&&d.continuation_authority===false&&(d.next_action===null?d.next_action_subject===null:typeof d.next_action==="string"&&p.base.pending==="none"&&(d.next_action_subject===d.subject||p.members.some(m=>m.project===d.subject&&m.repositories.includes(d.next_action_subject)))));}
 ok(p.views.continuity.filter(r=>r.kind==="continuity").length===subjects.size);
 return p;
}
export async function parseV3(text,hash){
 ok(typeof text==="string"&&new TextEncoder().encode(text).byteLength<=RICH_MAX);
 const e=JSON.parse(text);ok(exact(e,["format","classification","sha256","projection"])&&e.format===3&&e.classification==="private"&&/^[0-9a-f]{64}$/.test(e.sha256)&&typeof e.projection==="string"&&await hash(e.projection)===e.sha256);
 return validateV3(JSON.parse(e.projection));
}
export function filterV3(rows,query,status,subjects,kind="all",since=null,at=null){
 const q=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return rows.filter(r=>(!subjects||r.subjects.some(s=>subjects.has(s))||r.subjects.length===0&&r.status==="suggestion"&&r.title==="reconcile pending")&&(status==="all"||r.status===status)&&(kind==="all"||r.kind===kind)&&(!since||r.at&&r.at>since)&&(!at||r.at&&r.at<=at)&&q.every(t=>[r.id,r.title,r.summary,r.detail,r.kind,...r.subjects].some(s=>String(s??"").toLowerCase().includes(t))));
}
export function activityBins(rows,since,at){
 const m=new Map();for(const r of rows){if(!r.at||r.at<=since||r.at>at||r.kind==="uncertainty")continue;const day=r.at.slice(0,10);const item=m.get(day)??{day,provider:0,observation:0,record:0};item[r.kind]++;m.set(day,item);}
 return [...m.values()].sort((a,b)=>a.day.localeCompare(b.day));
}
