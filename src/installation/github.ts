import { createHash } from "node:crypto";
import { validate } from "../memory/core.ts";
import { validateHistory } from "../memory/history.ts";
import type { History } from "../memory/history.ts";
import { stageSynchronization } from "../synchronization/core.ts";
import type { RefreshRequest } from "../synchronization/core.ts";
import { nativeSourceTransport } from "../intelligence/collector.ts";
import { INSTALL_REF } from "./core.ts";
import type { Target } from "./core.ts";
import type { Host } from "../agent/core.ts";
import { githubTransport } from "../discovery/github.ts";
const rid=/^github\.com:([1-9][0-9]{0,19})$/;
const sha=/^[0-9a-f]{40}$/;
const name=/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/;
const MAX=12*1024*1024;
export function githubReadHost(token:string,config:{target:Target;reference:string;scope:string[];sourceRead:boolean},fetcher:typeof fetch=fetch):Host {
  if(typeof token!=="string"||!token.trim()||/\s/.test(token))throw Error("credential unavailable");
  const cfg=structuredClone(config);
  const match=rid.exec(cfg.target.repository);
  if(!match||cfg.target.ref!==INSTALL_REF||typeof cfg.reference!=="string"||!cfg.reference.trim()||!Array.isArray(cfg.scope)||new Set(cfg.scope).size!==cfg.scope.length||cfg.scope.some(x=>!rid.test(x))||typeof cfg.sourceRead!=="boolean")throw Error("invalid host binding");
  const sameTarget=(t:Target)=>t.installationId===cfg.target.installationId&&t.repository===cfg.target.repository&&t.ref===INSTALL_REF;
  async function get(path:string){
    const url="https://api.github.com"+path;
    let res:Response;
    try{res=await fetcher(url,{method:"GET",redirect:"error",headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,"X-GitHub-Api-Version":"2026-03-10"},signal:AbortSignal.timeout(15000)});}catch{throw Error("GitHub read unavailable");}
    if(res.status!==200)throw Error("GitHub read denied or unavailable");
    const reader=res.body?.getReader();if(!reader)throw Error("missing response");
    const chunks:Uint8Array[]=[];let size=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX){await reader.cancel();throw Error("response limit");}chunks.push(value);}}finally{reader.releaseLock();}
    try{return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}catch{throw Error("invalid GitHub response");}
  }
  async function describe(){const d=await get("/repositories/"+match![1]);if(!Number.isSafeInteger(d.id)||String(d.id)!==match![1]||d.private!==true||d.visibility!=="private"||typeof d.full_name!=="string"||!name.test(d.full_name))throw Error("private repository identity mismatch");return d.full_name;}
  return {read:async target=>{
    if(!sameTarget(target))throw Error("target denied");
    const full=await describe(),base="/repos/"+full;
    const ref=await get(base+"/git/ref/heads/RepoTracelith");
    if(ref.ref!==INSTALL_REF||ref.object?.type!=="commit"||!sha.test(ref.object.sha))throw Error("invalid ref");
    const revision=ref.object.sha;
    const file=await get(base+"/contents/state/memory.json?ref="+revision);
    if(file.type!=="file"||file.path!=="state/memory.json"||file.encoding!=="base64"||typeof file.content!=="string"||!sha.test(file.sha)||!Number.isSafeInteger(file.size)||file.size<0||file.size>1024*1024)throw Error("invalid memory file");
    const encoded=file.content.replace(/\r?\n/g,"");
    const bytes=Buffer.from(encoded,"base64");
    if(bytes.toString("base64")!==encoded||bytes.length!==file.size||createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex")!==file.sha)throw Error("memory blob mismatch");
    let memory:any,memory_json:string;try{memory_json=new TextDecoder("utf-8",{fatal:true}).decode(bytes);memory=JSON.parse(memory_json);}catch{throw Error("invalid memory JSON");}
    const rich=memory?.schema_version===2||memory?.schema_version===3;if(rich)validateHistory(memory);else validate(memory);const m=rich?memory.legacy:memory;
    if(m.installation.id!==target.installationId||m.installation.repository!==target.repository||m.installation.ref!==target.ref||cfg.scope.some(id=>!m.scope.repositories.includes(id)))throw Error("installation binding mismatch");
    if(cfg.scope.length!==m.scope.repositories.length)throw Error("full private read scope required");
    // Recheck repository identity and privacy after reads; no claim of atomic visibility.
    if(await describe()!==full)throw Error("repository changed during read");
    const finalRef=await get(base+"/git/ref/heads/RepoTracelith");
    if(finalRef.ref!==INSTALL_REF||finalRef.object?.type!=="commit"||finalRef.object.sha!==revision)throw Error("installation changed during read");
    return {repository:target.repository,ref:target.ref,revision,memory,memory_json,grant:{target:structuredClone(target),read:true,stage:false,sourceRead:cfg.sourceRead,reference:cfg.reference,scope:[...cfg.scope]}};
  },...(cfg.sourceRead?{transport:githubTransport(token,fetcher),intelligenceTransport:nativeSourceTransport(token,cfg.scope,fetcher)}:{})};
}

/** A private, revision-bound preview; no remote mutation and no raw memory or token in the result. */
export async function previewNativeRefresh(token:string,config:Parameters<typeof githubReadHost>[1],expectedRevision:string,request:RefreshRequest,fetcher:typeof fetch=fetch){
  const cfg=structuredClone(config),q=structuredClone(request);
  if(!sha.test(expectedRevision)||!cfg.sourceRead||!Array.isArray(q.scope)||q.scope.some(id=>!cfg.scope.includes(id)))throw Error("native preview denied");
  const host=githubReadHost(token,cfg,fetcher);
  const before=await host.read(cfg.target),h=before.memory as History;
  if(before.revision!==expectedRevision)throw Error("stale expected revision");
  if(h.schema_version!==2&&h.schema_version!==3)throw Error("rich memory required");
  validateHistory(h);
  if(!["initialized","active"].includes(h.legacy.installation.lifecycle)||cfg.scope.length!==h.legacy.scope.repositories.length)throw Error("full active private scope required");
  const result=await stageSynchronization(h,before.revision,q,cfg.scope,nativeSourceTransport(token,q.scope,fetcher));
  const after=await host.read(cfg.target);
  if(after.revision!==before.revision||(after as any).memory_json!==(before as any).memory_json)throw Error("installation changed during preview");
  return {classification:"private" as const,status:"preview_not_committed" as const,revision:before.revision,plan:result.plan,reused:result.reused,changes:result.changes,batch:result.batch};
}
