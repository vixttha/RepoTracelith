import { createHash } from "node:crypto";
import { discover,normalize } from "../discovery/github.ts";
import type { Transport,Page } from "../discovery/github.ts";
export const kinds=Object.freeze(["repository","branch","tag","release","issue","pull","tree","indicator"] as const);
export type Kind=typeof kinds[number];
export type Evidence={repository:string;kind:Kind;key:string;data:Record<string,unknown>;event_at:string|null;source:string};
export type Coverage={repository:string;kind:Kind;status:"complete"|"partial"|"unknown";error:string|null;retry_after_seconds?:number};
export type Batch={format:1;id:string;base_revision:string;scope:string[];observed_at:string;records:Evidence[];coverage:Coverage[];requests:number};
const rid=/^github\.com:[1-9][0-9]{0,19}$/,sha=/^[a-f0-9]{40}$/;
const secret=/(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._~-]{12,})/i;
export const safe=(v:unknown,n=200):v is string=>typeof v==="string"&&v.length>0&&v.length<=n&&!/[\u0000-\u001f\u007f]/.test(v)&&!secret.test(v);
export const time=(v:unknown):v is string=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const timestamp=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))?new Date(v).toISOString():null;
const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
export const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(canonical(v))).digest("hex");
export const evidenceKey=(e:Evidence)=>JSON.stringify([e.repository,e.kind,e.key]);
const ref=(v:unknown)=>safe(v)&&/^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(v)&&!v.includes("..")&&!v.includes("//")&&!v.split("/").some(s=>!s||s.startsWith(".")||s.endsWith(".")||s.endsWith(".lock"));
const id=(v:unknown)=>Number.isSafeInteger(v)&&Number(v)>0?String(v):null;
const hex=(v:unknown):v is string=>typeof v==="string"&&sha.test(v);
const hdr=(p:Page,k:string)=>Object.entries(p.headers??{}).find(([n])=>n.toLowerCase()===k)?.[1];
const endpoint=(repo:string,path:string)=>"https://api.github.com/repositories/"+repo.slice(11)+"/"+path;
const selectors=["README.md","package.json","pyproject.toml","Cargo.toml","go.mod","VERSION"];
const pathSafe=(s:unknown)=>safe(s,500)&&!s.startsWith("/")&&!s.includes("\\")&&!s.split("/").some(x=>!x||x==="."||x==="..");
export function normalizeResource(repository:string,kind:Kind,x:any):Evidence|null {
  if(!rid.test(repository)||!x||typeof x!=="object")return null;
  let key:string|null=null,data:Record<string,unknown>={},event_at:string|null=null,source="";
  if(kind==="repository"){const r=normalize(x);if(!r||r.id!==repository)return null;key=repository;data={...r};source="repository:"+repository;event_at=timestamp(x.updated_at);}
  else if(kind==="branch"||kind==="tag"){if(!ref(x.name)||!hex(x.commit?.sha))return null;key="refs/"+(kind==="branch"?"heads/":"tags/")+x.name;data={ref:key,commit:x.commit.sha,...(kind==="branch"?{protected:typeof x.protected==="boolean"?x.protected:null}:{resolution:"provider_reported_commit"})};source=key;}
  else if(kind==="release"){key=id(x.id);if(!key||!ref(x.tag_name)||typeof x.draft!=="boolean"||typeof x.prerelease!=="boolean")return null;event_at=timestamp(x.published_at);if(!x.draft&&!event_at)return null;data={tag:x.tag_name,draft:x.draft,prerelease:x.prerelease,published_at:event_at};source="release:"+key;}
  else if(kind==="issue"||kind==="pull"){key=id(x.id);if(!key||!id(x.number)||!["open","closed"].includes(x.state))return null;event_at=timestamp(x.updated_at);if(!event_at)return null;data={number:String(x.number),state:x.state,...(kind==="pull"?{draft:typeof x.draft==="boolean"?x.draft:null,merged_at:timestamp(x.merged_at),merge_evidence:timestamp(x.merged_at)?"reported_merged":"unknown"}:{})};source=kind+":"+key;}
  else if(kind==="tree"){if(!pathSafe(x.path)||!hex(x.sha)||!hex(x.commit)||!["100644","100755","040000","120000","160000"].includes(x.mode)||!["blob","tree","commit"].includes(x.type))return null;key=x.path;data={path:x.path,object:x.sha,commit:x.commit,mode:x.mode,type:x.type};source="tree:"+x.commit+":"+x.path;}
  else if(kind==="indicator"){if(!selectors.includes(x.path)||!hex(x.commit)||!hex(x.blob)||!safe(x.claim,500)||!Array.isArray(x.dependencies)||x.dependencies.length>100||x.dependencies.some((d:any)=>!safe(d,200)))return null;key=x.path;data={path:x.path,commit:x.commit,blob:x.blob,claim:x.claim,dependencies:[...new Set(x.dependencies)].sort(),classification:"declared_or_inferred"};source="blob:"+x.blob;}
  if(!key)return null;return {repository,kind,key,data,event_at,source};
}
function next(p:Page,url:string,page:number){const l=hdr(p,"link");if(!l)return false;const parts=l.split(","),n=parts.filter(s=>/rel="next"/.test(s));if(!n.length)return false;if(n.length!==1)throw Error("invalid_response");const m=n[0].match(/^\s*<([^>]+)>;\s*rel="next"\s*$/);if(!m)throw Error("invalid_response");const a=new URL(m[1]),b=new URL(url);b.searchParams.set("page",String(page+1));if(a.origin!==b.origin||a.pathname!==b.pathname||a.username||a.password||a.hash||a.searchParams.size!==b.searchParams.size||[...b.searchParams].some(([k,v])=>a.searchParams.getAll(k).length!==1||a.searchParams.get(k)!==v))throw Error("invalid_response");return true;}
export async function collectIntelligence(input:{scope:string[];revision:string;at:string;resources?:Kind[];maxPages?:number;maxRequests?:number;maxBytes?:number},transport:Transport,reuse?:{repository:string;commit:string;tree:Evidence[];indicators:Evidence[]},onReuse?:()=>void):Promise<Batch>{
  const x=structuredClone(input),scope=[...x.scope].sort(),resources=x.resources??[...kinds],pages=x.maxPages??20,limit=x.maxRequests??100,max=x.maxBytes??8*1024*1024;
  if(!sha.test(x.revision)||!time(x.at)||scope.length>1000||scope.some(s=>!rid.test(s))||new Set(scope).size!==scope.length||!resources.includes("repository")||new Set(resources).size!==resources.length||resources.some(k=>!kinds.includes(k))||!Number.isInteger(pages)||pages<1||pages>20||!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(max)||max<1024||max>8*1024*1024)throw Error("invalid collection request");
  const records:Evidence[]=[],coverage:Coverage[]=[];let requests=0,limited=false,retry:number|undefined,used=0;
  async function get(url:string):Promise<Page>{if(limited)throw Error("rate_limit");if(requests>=limit)throw Error("budget");requests++;let p:Page;try{p=await transport(url);}catch{throw Error("network");}if(!p||!Number.isInteger(p.status)||!p.headers)throw Error("invalid_response");if(p.status===429||(p.status===403&&(hdr(p,"retry-after")||hdr(p,"x-ratelimit-remaining")==="0"))){limited=true;const n=Number(hdr(p,"retry-after")??60),reset=Number(hdr(p,"x-ratelimit-reset")??0);retry=Math.min(9999999999,Math.max(60,Number.isFinite(n)?Math.ceil(n):60,Number.isFinite(reset)?Math.ceil(reset-Date.parse(x.at)/1000):0));throw Error("rate_limit");}if(p.status!==200)throw Error([401,403,404].includes(p.status)?"missing_scope":p.status>=500?"network":"invalid_response");return p;}
  const push=(e:Evidence)=>{const size=Buffer.byteLength(JSON.stringify(e));if(used+size>max-512)throw Error("budget");used+=size;records.push(e);};
  const mark=(repository:string,kind:Kind,status:Coverage["status"],error:string|null)=>coverage.push({repository,kind,status,error,...(error==="rate_limit"&&retry!==undefined?{retry_after_seconds:retry}:{})});
  const err=(e:any)=>["network","invalid_response","missing_scope","rate_limit","budget","conflict","truncated","unresolved"].includes(e?.message)?e.message:"invalid_response";
  for(const repository of scope){
    let info:any;
    try{info=(await get("https://api.github.com/repositories/"+repository.slice(11))).body;const e=normalizeResource(repository,"repository",info);if(!e)throw Error("invalid_response");push(e);mark(repository,"repository","complete",null);}
    catch(e){mark(repository,"repository","unknown",err(e));for(const k of resources.filter(k=>k!=="repository"))mark(repository,k,"unknown","unresolved");continue;}
    const seen=new Map<Kind,Evidence[]>();let treeRows:Evidence[]=[],commit:string|undefined;
    for(const kind of resources.filter(k=>!["repository","tree","indicator"].includes(k))){
      const all=new Map<string,Evidence>(),bad=new Set<string>();let failure:string|null=null;
      try{for(let page=1;page<=pages;page++){const route=({branch:"branches",tag:"tags",release:"releases",issue:"issues",pull:"pulls"} as any)[kind];const url=endpoint(repository,route)+"?per_page=100&page="+page+(kind==="issue"||kind==="pull"?"&state=all":"");const p=await get(url);if(!Array.isArray(p.body)||p.body.length>100)throw Error("invalid_response");for(const raw of p.body){if(kind==="issue"&&raw?.pull_request)continue;const e=normalizeResource(repository,kind,raw);if(!e){failure="invalid_response";continue;}if(bad.has(e.key))continue;const prior=all.get(e.key);if(prior&&digest(prior)!==digest(e)){all.delete(e.key);bad.add(e.key);failure="conflict";}else all.set(e.key,e);}if(!next(p,url,page))break;if(page===pages)failure="budget";}}
      catch(e){failure=err(e);}
      const kept:Evidence[]=[];try{for(const e of [...all.values()].sort((a,b)=>order(a.key,b.key))){push(e);kept.push(e);}}catch(e){failure=err(e);}seen.set(kind,kept);mark(repository,kind,failure?(kept.length?"partial":"unknown"):"complete",failure);
    }
    if(resources.includes("tree")||resources.includes("indicator")){
      let failure:string|null=null;
      try{const b=seen.get("branch")?.find(e=>e.key==="refs/heads/"+info.default_branch);if(b)commit=String(b.data.commit);else{const p=await get(endpoint(repository,"commits/"+encodeURIComponent(info.default_branch)));if(!hex((p.body as any)?.sha))throw Error("invalid_response");commit=(p.body as any).sha;}
        if(reuse&&reuse.repository===repository&&reuse.commit===commit){
          const chosen=[...(resources.includes("tree")?reuse.tree:[]),...(resources.includes("indicator")?reuse.indicators:[])];
          if(chosen.some(e=>e.repository!==repository||e.data.commit!==commit||!["tree","indicator"].includes(e.kind)))throw Error("invalid_response");
          const size=chosen.reduce((n,e)=>n+Buffer.byteLength(JSON.stringify(e)),0);if(used+size>max-512)throw Error("budget");
          for(const e of chosen)push(structuredClone(e));if(resources.includes("tree"))mark(repository,"tree","complete",null);if(resources.includes("indicator"))mark(repository,"indicator","complete",null);onReuse?.();continue;
        }
        const c=await get(endpoint(repository,"git/commits/"+commit)),tree=(c.body as any)?.tree?.sha;if(!hex(tree)||(c.body as any)?.sha!==commit)throw Error("invalid_response");
        const p=await get(endpoint(repository,"git/trees/"+tree)+"?recursive=1"),v=p.body as any;if(v?.sha!==tree||!Array.isArray(v.tree)||typeof v.truncated!=="boolean")throw Error("invalid_response");
        if(v.truncated)failure="truncated";const keys=new Set<string>();for(const raw of v.tree){const e=normalizeResource(repository,"tree",{...raw,commit});if(!e||keys.has(e.key)){failure="invalid_response";continue;}keys.add(e.key);if(resources.includes("tree"))push(e);treeRows.push(e);}
      }catch(e){failure=err(e);}
      if(resources.includes("tree"))mark(repository,"tree",failure?(treeRows.length?"partial":"unknown"):"complete",failure);
      if(resources.includes("indicator")){let problem=failure,count=0;for(const row of treeRows.filter(e=>selectors.includes(e.key)&&e.data.mode==="100644"&&e.data.type==="blob"))try{
        const p=await get(endpoint(repository,"git/blobs/"+row.data.object)),v=p.body as any;if(v?.sha!==row.data.object||v.encoding!=="base64"||typeof v.content!=="string"||!Number.isSafeInteger(v.size)||v.size<0||v.size>256*1024)throw Error("invalid_response");
        const s=v.content.replace(/\r?\n/g,""),bytes=Buffer.from(s,"base64");if(bytes.toString("base64")!==s||bytes.length!==v.size||createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex")!==v.sha)throw Error("invalid_response");
        const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes);if(secret.test(text))throw Error("invalid_response");let claim="Declared "+row.key,dependencies:string[]=[];
        if(row.key==="package.json"){const j=JSON.parse(text);claim="Node package manifest";dependencies=Object.keys({...j.dependencies,...j.devDependencies}).filter(d=>safe(d,200));if(dependencies.length>100)throw Error("budget");}
        if(row.key==="README.md"){claim=text.split(/\r?\n/).find(s=>/^# /.test(s))?.slice(2,502)??"README present";}
        if(row.key==="VERSION"){claim=text.trim();if(!safe(claim,80))throw Error("invalid_response");}
        const e=normalizeResource(repository,"indicator",{path:row.key,commit,blob:v.sha,claim,dependencies});if(!e)throw Error("invalid_response");push(e);count++;
      }catch(e){problem=err(e);}mark(repository,"indicator",problem?(count?"partial":"unknown"):"complete",problem);}
    }
  }
  records.sort((a,b)=>order(evidenceKey(a),evidenceKey(b)));coverage.sort((a,b)=>order(a.repository+":"+a.kind,b.repository+":"+b.kind));
  const body={format:1 as const,base_revision:x.revision,scope,observed_at:x.at,records,coverage,requests};
  const result={...body,id:digest(body)};if(Buffer.byteLength(JSON.stringify(result))>max)throw Error("batch envelope exceeds budget");return structuredClone(result);
}
// Only collector routes; caller supplies ephemeral credentials, never stored.
export function intelligenceTransport(token:string,fetcher:typeof fetch=fetch):Transport{
  if(typeof token!=="string"||!token.trim()||token.length>2000||/\s/.test(token))throw Error("invalid credential");
  return async url=>{const u=new URL(url);if(u.origin!=="https://api.github.com"||u.username||u.password||u.hash||!/^\/repositories\/[1-9][0-9]{0,19}(?:\/(?:branches|tags|releases|issues|pulls|commits\/[A-Za-z0-9._%/-]+|git\/(?:commits|trees|blobs)\/[a-f0-9]{40}))?$/.test(u.pathname)||u.pathname.includes("..")||/%(?!2F)/i.test(u.pathname))throw Error("endpoint denied");const p=await fetcher(url,{method:"GET",redirect:"error",headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,"X-GitHub-Api-Version":"2026-03-10"},signal:AbortSignal.timeout(15000)});const reader=p.body?.getReader();let n=0;const chunks:Uint8Array[]=[];if(reader)try{for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>4*1024*1024){await reader.cancel();throw Error("response limit");}chunks.push(value);}}finally{reader.releaseLock();}let body:unknown=null;try{body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}catch{if(p.status===200)throw Error("invalid response");}return {status:p.status,headers:Object.fromEntries(p.headers),body};};
}

/** Scope-bound native collection. No ambient repository authority or arbitrary query routes. */
export function nativeSourceTransport(token:string,scope:string[],fetcher:typeof fetch=fetch):Transport{
  if(!Array.isArray(scope)||scope.length>10000||new Set(scope).size!==scope.length||scope.some(s=>typeof s!=="string"||!rid.test(s)))throw Error("invalid native scope");
  const allowed=new Set(scope),send=intelligenceTransport(token,fetcher);
  return async url=>{
    const u=new URL(url),m=/^\/repositories\/([1-9][0-9]{0,19})(?:\/(.*))?$/.exec(u.pathname);
    if(u.origin!=="https://api.github.com"||u.username||u.password||u.hash||!m||!allowed.has("github.com:"+m[1]))throw Error("native scope denied");
    const route=m[2]??"",p=u.searchParams;
    const exact=(keys:string[])=>p.size===keys.length&&keys.every(k=>p.getAll(k).length===1);
    const list=["branches","tags","releases","issues","pulls"].includes(route);
    if(list){
      const state=route==="issues"||route==="pulls";
      if(!exact(state?["per_page","page","state"]:["per_page","page"])||p.get("per_page")!=="100"||!/^(?:[1-9]|1[0-9]|20)$/.test(p.get("page")??"")||(state&&p.get("state")!=="all"))throw Error("native query denied");
    }else if(/^git\/trees\/[a-f0-9]{40}$/.test(route)){
      if(!exact(["recursive"])||p.get("recursive")!=="1")throw Error("native query denied");
    }else if(p.size!==0||!(route===""||/^git\/(?:commits|blobs)\/[a-f0-9]{40}$/.test(route)||/^commits\/(?:[A-Za-z0-9._-]|%2F)+$/i.test(route)))throw Error("native endpoint denied");
    // The existing transport also rejects redirects, unsafe paths and excess response bytes.
    return send(url);
  };
}
