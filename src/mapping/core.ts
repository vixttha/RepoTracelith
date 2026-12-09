// Pure grouping and map projection; host authorization and persistence are external.
import { append, validate, project } from "../memory/core.ts";
type Endpoint={kind:"repository"|"project";id:string};
type Revision={installationId:string;expectedRevision:string;actualRevision:string};
type Proposal={id:string;source:Endpoint;target:Endpoint;kind:string;status:string;evidence:string[];rationale:string};
const sha=/^[0-9a-f]{40}$/;
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0;
const key=(e:Endpoint)=>e.kind+":"+e.id;
function clock(at:string){if(typeof at!=="string"||!Number.isFinite(Date.parse(at))||new Date(at).toISOString()!==at)throw Error("invalid clock");}
function writable(base:unknown, binding:Revision){
  validate(base);
  if(binding.installationId!==base.installation.id||!sha.test(binding.expectedRevision)||binding.expectedRevision!==binding.actualRevision)throw Error("installation or revision mismatch");
  if(!["initialized","active"].includes(base.installation.lifecycle))throw Error("installation unavailable");
  return base;
}
export function addProject(base:unknown,binding:Revision,id:string,title:string){
  const m=writable(base,binding);
  return append(m,{projects:[{id,title}]},binding.expectedRevision,binding.actualRevision);
}
function evidenceFor(m:ReturnType<typeof writable>,p:Proposal,at:string){
  clock(at);
  if(!Array.isArray(p.evidence)||!p.evidence.length||new Set(p.evidence).size!==p.evidence.length)throw Error("evidence required");
  const observations=new Map(m.observations.map(o=>[o.id,o]));
  const endpoints=new Set([key(p.source),key(p.target)]);
  for(const id of p.evidence){
    const o=observations.get(id);
    if(!o||o.observed_at>at||!endpoints.has(key(o.subject)))throw Error("unrelated or future evidence");
  }
  if(p.kind==="member_of"&&!p.evidence.some(id=>key(observations.get(id)!.subject)===key(p.source)))throw Error("membership needs repository evidence");
}
export function proposeRelationship(base:unknown,binding:Revision,proposal:Proposal,at:string){
  const m=writable(base,binding);
  if(proposal.status!=="proposed"||key(proposal.source)===key(proposal.target))throw Error("proposal required; no self edge");
  evidenceFor(m,proposal,at);
  return append(m,{relationships:[proposal]},binding.expectedRevision,binding.actualRevision);
}
// Exact normalized name match is only a candidate, never a classification.
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
export function suggestMemberships(base:unknown,revision:string,at:string,maxAgeMs:number,destination:"private"){
  const view=project(base,revision,at,maxAgeMs,destination);
  const byTitle=new Map<string,string[]>();
  for(const p of view.projects){
    const n=normalize(p.title);if(n)byTitle.set(n,[...(byTitle.get(n)??[]),p.id]);
  }
  const existing=new Set(view.relationships.filter((e:any)=>e.kind==="member_of"&&(e.status!=="owner_confirmed"||e.confirmation_current)).map((e:any)=>e.source.id+"|"+e.target.id));
  const inaccessible=new Map<string,boolean>();
  for(const op of [...view.coverage].sort((a,b)=>cmp(a.at,b.at)||cmp(a.id,b.id)))for(const id of op.scope)inaccessible.set(id,op.coverage?op.coverage.unknown.includes(id):op.outcome!=="complete");
  const results=[];
  for(const g of view.observed){
    if(!g.key.startsWith("repository:")||!g.key.endsWith(":name")||g.conflict)continue;
    const usable=g.records.filter((o:any)=>!o.stale&&o.completeness==="complete"&&typeof o.value==="string");
    if(!usable.length||inaccessible.get(usable[0].subject.id))continue;
    const n=normalize(usable[0].value.split("/").at(-1));
    for(const projectId of byTitle.get(n)??[]){
      const repositoryId=usable[0].subject.id;
      if(existing.has(repositoryId+"|"+projectId))continue;
      results.push({source:{kind:"repository",id:repositoryId},target:{kind:"project",id:projectId},kind:"member_of",status:"proposed",evidence:usable.map((o:any)=>o.id).sort(cmp),rationale:"Normalized repository name matches project title; owner review required."});
      if(results.length>10000)throw Error("suggestion limit");
    }
  }
  return structuredClone(results);
}
type Acceptance={proposalId:string;decisionId:string;relationshipId:string;approvalReference:string;at:string;supersedes:string[]};
export function acceptMembership(base:unknown,binding:Revision,input:Acceptance){
  const m=writable(base,binding);clock(input.at);
  if(typeof input.approvalReference!=="string"||!input.approvalReference.trim())throw Error("owner approval reference required");
  const p=m.relationships.find(e=>e.id===input.proposalId);
  if(!p||p.kind!=="member_of"||p.status!=="proposed")throw Error("membership proposal required");
  evidenceFor(m,p as Proposal,input.at);
  const accepted=m.decisions.filter(d=>d.status==="accepted"&&d.field==="membership"&&key(d.subject)===key(p.source));
  if(accepted.some(d=>d.at>=input.at))throw Error("decision clock must advance");
  const replaced=new Set(accepted.flatMap(d=>d.supersedes));
  const current=accepted.filter(d=>!replaced.has(d.id)).map(d=>d.id).sort(cmp);
  if(!Array.isArray(input.supersedes)||JSON.stringify([...input.supersedes].sort(cmp))!==JSON.stringify(current))throw Error("explicit current decision reconciliation required");
  const decision={id:input.decisionId,subject:p.source,field:"membership",value:p.target.id,actor:"owner",status:"accepted",at:input.at,approval_reference:input.approvalReference,rationale:"Explicit owner acceptance of proposal "+p.id,supersedes:current};
  const edge={...p,id:input.relationshipId,status:"owner_confirmed",decision:decision.id,proposal:p.id,rationale:"Owner acceptance of proposal "+p.id};
  return append(m,{decisions:[decision],relationships:[edge]},binding.expectedRevision,binding.actualRevision);
}
export const legend={
  proposed:"Proposed — unverified",
  observed:"Observed record — source evidence declared, not independently verified",
  owner_confirmed:"Owner-confirmed — current decision",
  historical:"Historical or future confirmation — not current",
  disputed:"Conflicting current owner decisions"
};
export function buildMap(base:unknown,revision:string,at:string,maxAgeMs:number,destination:"private"){
  validate(base);
  const view=project(base,revision,at,maxAgeMs,destination);
  const observations=new Map(base.observations.map(o=>[o.id,o]));
  const latestCoverage=new Map<string,any>();
  for(const op of [...view.coverage].sort((a,b)=>cmp(a.at,b.at)||cmp(a.id,b.id))){
    for(const id of op.scope)latestCoverage.set(id,op.coverage?(op.coverage.unknown.includes(id)?"unknown":"seen"):"unspecified");
  }
  const names=new Map(view.observed.filter((g:any)=>g.key.startsWith("repository:")&&g.key.endsWith(":name")).map((g:any)=>[g.key,g]));
  const nodes=[...view.repositories.map((r:any)=>{
    const g:any=names.get("repository:"+r.id+":name");
    const values=(g?.records??[]).filter((o:any)=>typeof o.value==="string").map((o:any)=>o.value);
    return {id:"repository:"+r.id,kind:"repository",record_id:r.id,label:!g?.conflict&&values.length?values[0]:r.id,aliases:[...new Set(values)].sort(),name_conflict:g?.conflict??false,stale:g?g.records.every((o:any)=>o.stale):null,coverage:latestCoverage.get(r.id)??"unspecified"};
  }),...view.projects.map((p:any)=>({id:"project:"+p.id,kind:"project",record_id:p.id,label:p.title,aliases:[],name_conflict:false,stale:null,coverage:"not_applicable"}))].sort((a,b)=>cmp(a.id,b.id));
  const conflicts=new Set(view.owner.filter((g:any)=>g.key.endsWith(":membership")&&g.conflict).map((g:any)=>g.key));
  const decisions=new Map(base.decisions.map(d=>[d.id,d]));
  const edges=view.relationships.map((r:any)=>{
    const evidence=r.evidence.map((id:string)=>{
      const o=observations.get(id)!;
      return {id,source:o.source,observed_at:o.observed_at,completeness:o.completeness,stale:o.observed_at>at||Date.parse(at)-Date.parse(o.observed_at)>maxAgeMs,future:o.observed_at>at};
    }).sort((a:any,b:any)=>cmp(a.id,b.id));
    const current=r.status==="owner_confirmed"&&r.confirmation_current;
    const status=r.status==="owner_confirmed"?(!current?"historical":conflicts.has(key(r.source)+":membership")?"disputed":"owner_confirmed"):r.status;
    return {id:r.id,source:key(r.source),target:key(r.target),kind:r.kind,status,canonical_status:r.status,rationale:r.rationale,evidence,proposal_id:r.proposal??null,decision:r.decision?{id:r.decision,at:decisions.get(r.decision)?.at}:null,label:legend[status as keyof typeof legend]};
  }).sort((a:any,b:any)=>cmp(a.id,b.id));
  const resolutions=new Map<string,string[]>();
  for(const e of edges)if(e.proposal_id)resolutions.set(e.proposal_id,[...(resolutions.get(e.proposal_id)??[]),e.id]);
  const edgeById=new Map(edges.map((e:any)=>[e.id,e]));
  for(const e of edges){
    const linked=(resolutions.get(e.id)??[]).sort(cmp);
    e.acceptance_edges=linked;
    e.proposal_resolution=e.status!=="proposed"?null:linked.some(id=>(edgeById.get(id) as any).status==="disputed")?"disputed":linked.some(id=>(edgeById.get(id) as any).status==="owner_confirmed")?"accepted":linked.length?"historical_acceptance":"unresolved";
  }
  const adjacent=new Map(nodes.map(n=>[n.id,new Set<string>()]));
  for(const e of edges){if(!adjacent.has(e.source)||!adjacent.has(e.target))throw Error("unresolved edge");adjacent.get(e.source)!.add(e.target);adjacent.get(e.target)!.add(e.source);}
  // Iterative weak connected components; includes all nodes, no recursion.
  const visited=new Set<string>(),components:string[][]=[];
  for(const n of nodes){if(visited.has(n.id))continue;const queue=[n.id];visited.add(n.id);
    for(let i=0;i<queue.length;i++)for(const other of adjacent.get(queue[i])!){if(!visited.has(other)){visited.add(other);queue.push(other);}}
    components.push(queue.sort(cmp));
  }
  const layout=components.flat().map((id,i)=>({id,x:(i%10)*220,y:Math.floor(i/10)*100}));
  const nodeById=new Map(nodes.map(n=>[n.id,n]));
  const list=edges.map((e:any)=>({id:e.id,source:e.source,target:e.target,source_label:nodeById.get(e.source)!.label,target_label:nodeById.get(e.target)!.label,kind:e.kind,status:e.status,label:e.label,proposal_resolution:e.proposal_resolution}));
  return structuredClone({schema_version:1,classification:"private",installation_id:view.installation_id,source_revision:revision,generated_at:at,legend,nodes,edges,components,layout,accessible:{nodes:nodes.map(n=>({id:n.id,label:n.label,kind:n.kind})),relationships:list}});
}
