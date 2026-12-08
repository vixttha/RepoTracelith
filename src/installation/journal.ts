// Optional POSIX cloud-volume implementation. Trusted private directory; no automatic lock expiry.
import { open, mkdir, lstat, readFile, rename, unlink, rmdir } from "node:fs/promises";
import { join,resolve } from "node:path";
import { randomUUID,createHash } from "node:crypto";
import type { Target } from "./core.ts";
const key=(t:Target)=>createHash("sha256").update(JSON.stringify([t.installationId,t.repository,t.ref])).digest("hex");
const missing=(e:any)=>e?.code==="ENOENT";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
async function syncDir(dir:string){const f=await open(dir,"r");try{await f.sync();}finally{await f.close();}}
export async function privateJournal(directory:string,target:Target){
  const dir=resolve(directory);
  const st=await lstat(dir);
  if(!st.isDirectory()||st.isSymbolicLink()||(st.mode&0o077)!==0)throw Error("private journal directory required");
  const stem=key(target),lock=join(dir,stem+".lock"),file=join(dir,stem+".json");
  let held=false;
  const bound=structuredClone(target);
  function check(t:Target){if(key(t)!==key(bound)||!held)throw Error("exclusive journal lock required");}
  async function read(t:Target){check(t);try{const s=await lstat(file);if(!s.isFile()||s.isSymbolicLink()||(s.mode&0o077)!==0||s.size>32*1024*1024)throw Error("invalid private journal");return JSON.parse(await readFile(file,"utf8"));}catch(e){if(missing(e))return null;throw e;}}
  async function write(t:Target,value:unknown){check(t);const body=JSON.stringify(value);if(Buffer.byteLength(body)>32*1024*1024)throw Error("journal size limit");const tmp=join(dir,stem+"."+randomUUID()+".tmp");const f=await open(tmp,"wx",0o600);try{await f.writeFile(body);await f.sync();}finally{await f.close();}try{await rename(tmp,file);await syncDir(dir);}finally{try{await unlink(tmp);}catch(e){if(!missing(e))throw e;}}}
  return {
    exclusive:async<T>(t:Target,work:()=>Promise<T>)=>{if(key(t)!==key(bound)||held)throw Error("installation lock busy");try{await mkdir(lock,{mode:0o700});}catch(e:any){if(e?.code==="EEXIST")throw Error("installation lock busy");throw e;}held=true;try{await syncDir(dir);return await work();}finally{held=false;await rmdir(lock);await syncDir(dir);}},
    load:read,
    claim:async(t:Target,j:unknown)=>{if(await read(t)!==null)return false;await write(t,j);return true;},
    replace:async(t:Target,old:unknown,next:unknown)=>{if(!same(await read(t),old))return false;await write(t,next);return true;},
    clear:async(t:Target,old:unknown)=>{const current=await read(t);if(current===null||!same(current,old))return false;await unlink(file);await syncDir(dir);return true;}
  };
}
