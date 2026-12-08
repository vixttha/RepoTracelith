import { randomUUID, createHash } from "node:crypto";
import { validate, append } from "../memory/core.ts";
import { discover } from "./github.ts";
import type { Transport } from "./github.ts";
const sha=/^[0-9a-f]{40}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
type Options={installationId:string;expectedRevision:string;actualRevision:string;scope:string[];at:string;maxPages?:number;id?:()=>string};
export async function stageRefresh(base:unknown, options:Options, transport:Transport) {
  validate(base);
  if(options.installationId!==base.installation.id||!sha.test(options.expectedRevision)||options.expectedRevision!==options.actualRevision)throw Error("installation or revision mismatch");
  if(!["initialized","active"].includes(base.installation.lifecycle))throw Error("installation not available");
  if(!Array.isArray(options.scope)||options.scope.some(x=>!base.scope.repositories.includes(x)))throw Error("scope denied");
  if(!Number.isFinite(Date.parse(options.at))||new Date(options.at).toISOString()!==options.at)throw Error("invalid scan clock");
  if(base.operations.some(x=>x.at>=options.at)||base.observations.some(x=>x.observed_at>=options.at))throw Error("scan clock must advance");
  const snapshot=structuredClone(base),scope=[...options.scope],at=options.at,revision=options.expectedRevision,makeId=options.id??randomUUID;
  const scan=await discover(scope,transport,options.maxPages,Date.parse(at));
  const id=makeId();if(!uuid.test(id))throw Error("invalid operation ID");
  const coverage={pages:String(scan.pages),seen:scan.rows.map(x=>x.id),unknown:scan.unknown,enumeration_complete:scan.enumeration_complete,content_inspected:false,...(scan.retry_after_seconds===undefined?{}:{retry_after_seconds:String(scan.retry_after_seconds)})};
  const op={id,scope:scan.scope,base_revision:revision,at,outcome:scan.outcome,errors:scan.errors,coverage};
  const repositories=scan.rows.filter(r=>!snapshot.repositories.some(x=>x.id===r.id)).map(r=>({id:r.id}));
  const observations=scan.rows.flatMap(row=>(["name","archived","visibility","description","default_branch"] as const).map(field=>({id:makeId(),subject:{kind:"repository",id:row.id},field,value:row[field],source:{repository:row.id,kind:"repository",reference:"GET /user/repos"},observed_at:at,scan:id,completeness:scan.outcome,supersedes:scan.outcome==="complete"?snapshot.observations.filter(x=>x.subject.kind==="repository"&&x.subject.id===row.id&&x.field===field).map(x=>x.id):[]})));
  const next=append(snapshot,{repositories,observations,operations:[op]},revision,revision);
  return {installation_id:snapshot.installation.id,base_revision:revision,base_digest:digest(snapshot),next_digest:digest(next),operation_id:id,scan,next,status:"staged" as const};
}
function canon(v:any):any{if(Array.isArray(v))return v.map(canon);if(v&&typeof v==="object")return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])]));return v;}
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(canon(v))).digest("hex");
export function reconcileRefresh(stage:Awaited<ReturnType<typeof stageRefresh>>, actualRevision:string, readback:unknown) {
  if(!sha.test(actualRevision))throw Error("invalid readback revision");
  validate(readback);validate(stage.next);
  if(readback.installation.id!==stage.installation_id||stage.next.installation.id!==stage.installation_id)return "conflict";
  const actual=readback.operations.find(x=>x.id===stage.operation_id);
  if(digest(stage.next)!==stage.next_digest)return "conflict";
  if(actualRevision===stage.base_revision)return actual||digest(readback)!==stage.base_digest?"conflict":"not_applied";
  if(!actual)return "conflict";
  return JSON.stringify(canon(readback))===JSON.stringify(canon(stage.next))?"matched_readback":"conflict";
}
