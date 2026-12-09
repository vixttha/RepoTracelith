import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { validate } from "../memory/core.ts";
import { migrateV1,initialAdvanced } from "../memory/history.ts";
export const INSTALL_REF="refs/heads/RepoTracelith";
export const VERSION=readFileSync(new URL("../../VERSION",import.meta.url),"utf8").trim();
if(!/^v0\.0\.0\.[1-9][0-9]*$/.test(VERSION)&&VERSION!=="v0.0.1")throw Error("invalid product VERSION");
const rid=/^github\.com:[1-9][0-9]{0,19}$/;
const sha=/^[0-9a-f]{40}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type Target={installationId:string;repository:string;ref:string};
export type Repository={id:string;visibility:string;initialized:boolean;defaultRef:string};
export type InstallPort={
  describe:(repository:string)=>Promise<Repository>;
  readRef:(repository:string,ref:string)=>Promise<string|null>;
  authorize:(repository:string,ref:string,approval:string)=>Promise<boolean>;
  prepareRoot:(repository:string,memory:unknown)=>Promise<string>;
  inspect:(repository:string,revision:string)=>Promise<{sha:string;parents:string[];paths:string[];memory:unknown}>;
  createRef:(repository:string,ref:string,revision:string)=>Promise<void>;
};
const canon=(x:any):any=>Array.isArray(x)?x.map(canon):x&&typeof x==="object"?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canon(x[k])])):x;
const same=(a:unknown,b:unknown)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
export function initialMemory(input:{repository:string;sourceRepository:string;sourceCommit:string;scope:string[];approvalReference:string;installationId?:string;schemaVersion?:1|2|3}){
  const x=structuredClone(input);
  if(!rid.test(x.repository)||!rid.test(x.sourceRepository)||x.repository===x.sourceRepository||!sha.test(x.sourceCommit)||!Array.isArray(x.scope)||x.scope.length>10000||x.scope.some(s=>!rid.test(s)||s===x.repository)||new Set(x.scope).size!==x.scope.length||typeof x.approvalReference!=="string"||!x.approvalReference.trim())throw Error("invalid installation plan");
  if(x.schemaVersion!==undefined&&x.schemaVersion!==1&&x.schemaVersion!==2&&x.schemaVersion!==3)throw Error("unsupported initial memory schema");
  const id=x.installationId??randomUUID();if(!uuid.test(id))throw Error("invalid installation identity");
  const memory={installation:{id,repository:x.repository,ref:INSTALL_REF,source_commit:x.sourceCommit,product_version:VERSION,schema_version:1,visibility:"private",lifecycle:"initialized"},scope:{repositories:[...x.scope].sort(),authority_reference:x.approvalReference},repositories:[],projects:[],relationships:[],observations:[],decisions:[],development:[],operations:[]};
  validate(memory);
  return {target:{installationId:id,repository:x.repository,ref:INSTALL_REF},source_repository:x.sourceRepository,memory:x.schemaVersion===3?initialAdvanced(migrateV1(JSON.stringify(memory))):x.schemaVersion===2?migrateV1(JSON.stringify(memory)):memory};
}
export async function initializePrivate(port:InstallPort,input:Parameters<typeof initialMemory>[0]){
  const x=structuredClone(input),plan=initialMemory(x),target=plan.target;
  async function guard(){const d=await port.describe(target.repository);if(d.id!==target.repository||d.visibility!=="private"||!d.initialized||d.defaultRef===INSTALL_REF||!await port.authorize(target.repository,INSTALL_REF,x.approvalReference))throw Error("private initialized target and explicit authority required");}
  await guard();
  if(await port.readRef(target.repository,INSTALL_REF)!==null)throw Error("installation already exists");
  const candidate=await port.prepareRoot(target.repository,structuredClone(plan.memory));
  if(!sha.test(candidate))throw Error("invalid candidate");
  const c=await port.inspect(target.repository,candidate);
  if(c.sha!==candidate||c.parents.length||!same(c.paths,["state/memory.json"])||!same(c.memory,plan.memory))throw Error("installation candidate mismatch");
  await guard();
  if(await port.readRef(target.repository,INSTALL_REF)!==null)throw Error("installation already exists");
  // createRef MUST be atomic create-only. No update or retry fallback.
  try{await port.createRef(target.repository,INSTALL_REF,candidate);}catch{/* exact readback only */}
  try{
    await guard();
    const actual=await port.readRef(target.repository,INSTALL_REF);
    if(actual!==candidate)return {status:actual===null?"not_created":"conflict",target,revision:actual};
    const verified=await port.inspect(target.repository,actual);
    if(verified.sha!==candidate||verified.parents.length||!same(verified.paths,["state/memory.json"])||!same(verified.memory,plan.memory))return {status:"conflict",target,revision:actual};
    return {status:"installed",target,revision:actual};
  }catch{return {status:"unresolved",target,revision:null};}
}
