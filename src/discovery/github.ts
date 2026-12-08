// Read-only GitHub metadata discovery. The host supplies authorized transport.
export const API = "https://api.github.com/user/repos";
const rid=/^github\.com:[1-9][0-9]{0,19}$/;
const secret=/(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._~-]{12,})/i;
export type Row={id:string;name:string;archived:boolean;visibility:string;description:string|null;default_branch:string};
export type Page={status:number;headers:Record<string,string>;body:unknown};
export type Transport=(url:string)=>Promise<Page>;
type ErrorCode="rate_limit"|"missing_scope"|"network"|"invalid_response"|"conflict"|"unknown";
export type Scan={scope:string[];rows:Row[];unknown:string[];pages:number;enumeration_complete:boolean;outcome:"complete"|"partial"|"denied"|"error";errors:ErrorCode[];retry_after_seconds?:number};
const goodText=(v:unknown,max:number)=>typeof v==="string"&&v.length<=max&&!/[\u0000-\u001f\u007f]/.test(v)&&!secret.test(v);
function cleanRef(v:unknown):boolean {
  return typeof v==="string"&&goodText(v,200)&&/^[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(v)&&!v.includes("..")&&!v.includes("//")&&!v.endsWith("/")&&!v.split("/").some(s=>s.startsWith(".")||s.endsWith(".")||s.endsWith(".lock"));
}
export function normalize(raw:unknown):Row|null {
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const r=raw as Record<string,unknown>;
  if(!Number.isSafeInteger(r.id)||Number(r.id)<=0||!goodText(r.full_name,200)||!/^[A-Za-z0-9-]+\/[A-Za-z0-9_.-]+$/.test(String(r.full_name))||typeof r.archived!=="boolean"||typeof r.visibility!=="string"||!["public","private","internal"].includes(r.visibility)||(r.description!==null&&!goodText(r.description,1000))||!cleanRef(r.default_branch))return null;
  return {id:"github.com:"+r.id,name:String(r.full_name),archived:r.archived,visibility:r.visibility,description:r.description as string|null,default_branch:String(r.default_branch)};
}
const urlFor=(page:number)=>API+"?per_page=100&page="+page;
function nextPage(link:string|undefined,page:number):boolean {
  if(!link)return false;
  const parts=link.split(",");
  const next=parts.filter(x=>/;\s*rel="next"\s*$/.test(x));
  if(!next.length){if(parts.some(x=>/\bnext\b/.test(x)))throw Error("invalid pagination");return false;}
  if(next.length!==1)throw Error("invalid pagination");
  const m=next[0].match(/^\s*<([^>]+)>;\s*rel="next"\s*$/);
  if(!m)throw Error("invalid pagination");
  const u=new URL(m[1]);
  if(u.origin!=="https://api.github.com"||u.pathname!=="/user/repos"||u.username||u.password||u.hash||u.searchParams.size!==2||u.searchParams.getAll("page").length!==1||u.searchParams.get("page")!==String(page+1)||u.searchParams.getAll("per_page").length!==1||u.searchParams.get("per_page")!=="100")throw Error("invalid pagination");
  return true;
}
function header(h:Record<string,string>,name:string){return Object.entries(h).find(([k])=>k.toLowerCase()===name)?.[1];}
function rateHint(h:Record<string,string>,now:number):number {
  const retry=header(h,"retry-after"),reset=header(h,"x-ratelimit-reset");
  const vals=[60];
  if(retry&&/^\d{1,10}$/.test(retry))vals.push(Number(retry));
  if(reset&&/^\d{1,10}$/.test(reset)&&header(h,"x-ratelimit-remaining")==="0")vals.push(Math.max(0,Math.ceil(Number(reset)-now/1000)));
  return Math.min(9999999999,Math.max(...vals));
}
export async function discover(scope:string[], transport:Transport, maxPages=20, now=Date.now()):Promise<Scan> {
  if(!Array.isArray(scope)||scope.length>10000||scope.some(x=>typeof x!=="string"||!rid.test(x))||new Set(scope).size!==scope.length||!Number.isInteger(maxPages)||maxPages<1||maxPages>100||!Number.isFinite(now))throw Error("invalid scan configuration");
  const requested=[...scope].sort(),allowed=new Set(requested),rows=new Map<string,Row>(),conflicted=new Set<string>(),errors=new Set<ErrorCode>();
  let pages=0,enumeration_complete=false,denied=false,retry_after_seconds:number|undefined;
  if(!scope.length)return {scope:requested,rows:[],unknown:[],pages,enumeration_complete:true,outcome:"complete",errors:[]};
  for(let page=1;page<=maxPages;page++){
    let result:Page;
    try{result=await transport(urlFor(page));}catch{errors.add("network");break;}
    if(!result||!Number.isInteger(result.status)||!result.headers||typeof result.headers!=="object"){errors.add("invalid_response");break;}
    if(result.status!==200){
      const limited=result.status===429||(result.status===403&&(header(result.headers,"retry-after")!==undefined||header(result.headers,"x-ratelimit-remaining")==="0"||/rate limit/i.test(typeof (result.body as any)?.message==="string"?(result.body as any).message:"")));
      if(limited){errors.add("rate_limit");retry_after_seconds=rateHint(result.headers,now);}
      else if([401,403,404].includes(result.status)){errors.add("missing_scope");denied=true;}
      else errors.add(result.status>=500?"network":"invalid_response");
      break;
    }
    if(!Array.isArray(result.body)||result.body.length>100){errors.add("invalid_response");break;}
    pages++;
    for(const raw of result.body){
      const n=(raw as any)?.id;
      if(!Number.isSafeInteger(n)||n<=0){errors.add("invalid_response");continue;}
      const id="github.com:"+n;
      if(!allowed.has(id))continue;
      const row=normalize(raw);
      if(!row){errors.add("invalid_response");rows.delete(id);conflicted.add(id);continue;}
      if(conflicted.has(id))continue;
      const prior=rows.get(id);
      if(prior&&JSON.stringify(prior)!==JSON.stringify(row)){rows.delete(id);conflicted.add(id);errors.add("conflict");}
      else rows.set(id,row);
    }
    try{
      if(!nextPage(header(result.headers,"link"),page)){enumeration_complete=true;break;}
      if(page===maxPages)errors.add("unknown");
    }catch{errors.add("invalid_response");break;}
  }
  const unknown=requested.filter(id=>!rows.has(id));
  if(unknown.length)errors.add("missing_scope");
  const outcome=errors.size?(pages?"partial":denied?"denied":"error"):"complete";
  return {scope:requested,rows:[...rows.values()].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),unknown,pages,enumeration_complete,outcome,errors:[...errors].sort(),...(retry_after_seconds===undefined?{}:{retry_after_seconds})};
}
// Credential is a host-supplied ephemeral value, never a memory field.
export function githubTransport(token:string, fetcher:typeof fetch=fetch):Transport {
  if(typeof token!=="string"||!token.trim()||/[\s\u0000-\u001f]/.test(token))throw Error("credential unavailable");
  return async url=>{
    if(!/^https:\/\/api\.github\.com\/user\/repos\?per_page=100&page=([1-9]|[1-9][0-9]|100)$/.test(url))throw Error("endpoint denied");
    const res=await fetcher(url,{method:"GET",redirect:"error",headers:{Accept:"application/vnd.github+json",Authorization:"Bearer "+token,"X-GitHub-Api-Version":"2026-03-10"},signal:AbortSignal.timeout(15000)});
    const headers=Object.fromEntries(res.headers.entries());
    const reader=res.body?.getReader();let length=0;const chunks:Uint8Array[]=[];
    if(reader)try{for(;;){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>4*1024*1024){await reader.cancel();throw Error("response limit");}chunks.push(value);}}finally{reader.releaseLock();}
    let body:unknown=null;try{body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));}catch{if(res.status===200)throw Error("invalid response");}
    return {status:res.status,headers,body};
  };
}
