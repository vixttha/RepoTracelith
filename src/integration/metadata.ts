// Closed set of owner-authorized, append-only metadata effects.
import { appendLegacy,resolveMembershipEvidence } from "../memory/history.ts";
import type { History } from "../memory/history.ts";
import { addProject,proposeRelationship,acceptMembership } from "../mapping/core.ts";
type Endpoint={kind:"repository"|"project";id:string};
export type MetadataRequest=
  |{kind:"register_repository";repository:string}
  |{kind:"create_project";id:string;title:string}
  |{kind:"propose_membership";id:string;repository:string;project:string;evidence:string[];rationale:string;at:string}
  |({kind:"accept_membership"}&Parameters<typeof acceptMembership>[2])
  |{kind:"lifecycle";id:string;subject:Endpoint;value:"active"|"retired"|"legacy"|"historical"|"unknown";at:string;approvalReference:string;supersedes:string[]};
const keys=(v:object,k:string[])=>Object.keys(v).length===k.length&&k.every(x=>Object.hasOwn(v,x));
const fields=["repositories","projects","relationships","observations","decisions","development","operations"] as const;
const same=(a:any,b:any)=>JSON.stringify(a)===JSON.stringify(b);
export function stageMetadata(h:History,revision:string,request:MetadataRequest){
  const x=structuredClone(request),m=h.legacy,binding={installationId:m.installation.id,expectedRevision:revision,actualRevision:revision};
  if(!x||!["initialized","active"].includes(m.installation.lifecycle))throw Error("metadata effect unavailable");
  let next=m,recordId:string;
  switch(x.kind){
    case "register_repository":
      if(!keys(x,["kind","repository"])||!m.scope.repositories.includes(x.repository)||m.repositories.some(r=>r.id===x.repository))throw Error("scoped unregistered repository required");
      return {next:appendLegacy(h,{repositories:[{id:x.repository}]},revision,revision),recordId:x.repository};
    case "create_project":
      if(!keys(x,["kind","id","title"]))throw Error("invalid project request");
      next=addProject(m,binding,x.id,x.title);recordId=x.id;break;
    case "propose_membership":
      if(!keys(x,["kind","id","repository","project","evidence","rationale","at"]))throw Error("invalid proposal request");
      const resolved=resolveMembershipEvidence(h,revision,x.repository,x.evidence,x.at);
      next=proposeRelationship(resolved.history.legacy,binding,{id:x.id,source:{kind:"repository",id:x.repository},target:{kind:"project",id:x.project},kind:"member_of",status:"proposed",evidence:resolved.evidence,rationale:x.rationale},x.at);recordId=x.id;break;
    case "accept_membership":
      if(!keys(x,["kind","proposalId","decisionId","relationshipId","approvalReference","at","supersedes"]))throw Error("invalid acceptance request");
      next=acceptMembership(m,binding,x);recordId=x.decisionId;break;
    case "lifecycle":{
      if(!keys(x,["kind","id","subject","value","at","approvalReference","supersedes"])||!x.subject||!keys(x.subject,["kind","id"])||typeof x.approvalReference!=="string"||!x.approvalReference.trim())throw Error("invalid lifecycle request");
      const prev=m.decisions.filter(d=>d.field==="lifecycle"&&d.status==="accepted"&&d.subject.kind===x.subject.kind&&d.subject.id===x.subject.id);
      if(prev.some(d=>d.at>=x.at))throw Error("decision clock must advance");
      const replaced=new Set(prev.flatMap(d=>d.supersedes)),current=prev.filter(d=>!replaced.has(d.id)).map(d=>d.id).sort();
      if(!Array.isArray(x.supersedes)||!same([...x.supersedes].sort(),current))throw Error("explicit lifecycle reconciliation required");
      return {next:appendLegacy(h,{decisions:[{id:x.id,subject:x.subject,field:"lifecycle",value:x.value,actor:"owner",status:"accepted",at:x.at,approval_reference:x.approvalReference,rationale:"Explicit owner lifecycle decision",supersedes:current}]},revision,revision),recordId:x.id};
    }
    default:throw Error("unsupported metadata effect");
  }
  const additions=Object.fromEntries(fields.map(k=>[k,next[k].slice(m[k].length)]));
  return {next:appendLegacy(h,additions,revision,revision),recordId};
}
