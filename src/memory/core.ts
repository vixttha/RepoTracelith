// Pure canonical-memory operations. No filesystem, network, credentials or host authority.
import schema from "./schema.json" with { type: "json" };
type Obj = Record<string, any>;
type Memory = { installation: Obj; scope: Obj; repositories: Obj[]; projects: Obj[]; relationships: Obj[]; observations: Obj[]; decisions: Obj[]; development: Obj[]; operations: Obj[] };
const collections = ["repositories","projects","relationships","observations","decisions","development","operations"] as const;
const fail = (path: string, reason: string): never => { throw new Error(path + ": " + reason); };
const isObject = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v) && (Object.getPrototypeOf(v)===Object.prototype || Object.getPrototypeOf(v)===null);
const own = (v: Obj, k: string) => Object.hasOwn(v,k);
const secret = /(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|Bearer\s+[A-Za-z0-9._~-]{12,})/i;
const sha = /^[0-9a-f]{40}$/;
const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
function checkTime(v: string, path: string) {
  if (!utc.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString()!==v) fail(path,"invalid UTC time");
}
function checkRef(v: string, path: string) {
  if (!/^refs\/(heads|tags)\/[A-Za-z0-9][A-Za-z0-9._/-]{0,199}$/.test(v) || v.includes("..") || v.includes("//") || v.includes("@{") || v.endsWith("/") || v.split("/").some(s=>s.startsWith(".")||s.endsWith(".")||s.endsWith(".lock"))) fail(path,"invalid git ref");
}
function shape(v: any, s: Obj, path: string, depth=0): void {
  if(depth>32) fail(path,"nesting limit");
  if (own(s,"const") && v!==s.const) fail(path,"unsupported constant");
  if(s.enum && !s.enum.includes(v)) fail(path,"unsupported enum");
  if(s.type) {
    const kind=v===null?"null":Array.isArray(v)?"array":typeof v;
    if(!(Array.isArray(s.type)?s.type:[s.type]).includes(kind)) fail(path,"wrong type");
  }
  if(typeof v==="string") {
    if(v.length>(s.maxLength??1000)||v.length<(s.minLength??0)) fail(path,"string length");
    if(/[\u0000-\u001f\u007f]/.test(v)||secret.test(v)) fail(path,"disallowed control or credential pattern");
    if(s.pattern&&!new RegExp(s.pattern).test(v)) fail(path,"invalid format");
  }
  if(s.type==="object") {
    if(!isObject(v)) fail(path,"plain object required");
    for(const k of Reflect.ownKeys(v)) {
      if(typeof k!=="string"||["__proto__","constructor","prototype"].includes(k)||!own(s.properties,k)) fail(path,"unknown or unsafe field");
      if(!Object.getOwnPropertyDescriptor(v,k)?.enumerable||!("value" in Object.getOwnPropertyDescriptor(v,k)!)) fail(path,"data fields only");
    }
    for(const k of s.required) if(!own(v,k)) fail(path+"."+k,"missing");
    for(const k of Object.keys(v)) shape(v[k],s.properties[k],path+"."+k,depth+1);
  }
  if(s.type==="array") {
    if(v.length>s.maxItems) fail(path,"array limit");
    if(Reflect.ownKeys(v).length!==v.length+1) fail(path,"non-JSON array");
    for(let i=0;i<v.length;i++) {
      const d=Object.getOwnPropertyDescriptor(v,String(i));
      if(!d||!("value" in d)) fail(path,"array data only");
      shape(d.value,s.items,path+"["+i+"]",depth+1);
    }
  }
}
const key=(e:Obj)=>e.kind+":"+e.id;
const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
function canon(v:any):any {
  if(Array.isArray(v)) return v.map(canon);
  if(isObject(v)) return Object.fromEntries(Object.keys(v).sort(order).map(k=>[k,canon(v[k])]));
  return v;
}
const eq=(a:any,b:any)=>JSON.stringify(canon(a))===JSON.stringify(canon(b));
const unique=(a:any[],path:string)=>{if(new Set(a).size!==a.length) fail(path,"duplicates");};
function index(rows:Obj[]):Map<string,Obj>{return new Map(rows.map(r=>[r.id,r]));}
export function validate(input: unknown): asserts input is Memory {
  shape(input,schema,"memory");
  const m=input as Memory;
  checkRef(m.installation.ref,"installation.ref");
  if(!m.installation.ref.startsWith("refs/heads/")) fail("installation.ref","branch required");
  unique(m.scope.repositories,"scope.repositories");
  const allowed=new Set(m.scope.repositories);
  const repos=index(m.repositories), projects=index(m.projects), obs=index(m.observations), dec=index(m.decisions), ops=index(m.operations);
  unique([m.installation.id,...collections.flatMap(c=>m[c].map(r=>r.id))],"record IDs");
  const subject=(e:Obj,p:string)=>{if(!(e.kind==="repository"?repos:projects).has(e.id)) fail(p,"unknown endpoint");};
  const source=(s:Obj,p:string)=>{if(!allowed.has(s.repository)) fail(p,"source outside declared scope");if(s.kind==="commit"&&!sha.test(s.reference))fail(p,"commit locator requires SHA");if(s.kind==="ref")checkRef(s.reference,p);};
  for(const r of m.repositories) if(!allowed.has(r.id))fail("repository","outside declared scope");
  for(const op of m.operations){
    checkTime(op.at,"operation.at");unique(op.scope,"operation.scope");
    if(op.scope.some((x:string)=>!allowed.has(x)))fail("operation.scope","outside declared scope");
    if(op.coverage){
      const c=op.coverage;
      unique(c.seen,"coverage.seen");unique(c.unknown,"coverage.unknown");
      if(Number(c.pages)>100||c.seen.some((x:string)=>!op.scope.includes(x))||c.unknown.some((x:string)=>!op.scope.includes(x)||c.seen.includes(x))||c.seen.length+c.unknown.length!==op.scope.length)fail("coverage","invalid partition");
      if(op.outcome==="complete"&&(!c.enumeration_complete||c.unknown.length))fail("coverage","incomplete scope");
      if(["denied","error"].includes(op.outcome)&&c.seen.length)fail("coverage","failed receipt has observations");
    }
    if(op.outcome==="complete"&&op.errors.length)fail("operation","complete with errors");
    if(op.outcome!=="complete"&&!op.errors.length)fail("operation","incomplete without error");
  }
  const history=(rows:Obj[],field:(r:Obj)=>string,clock:string,p:string)=>{
    const map=index(rows);
    for(const r of rows){
      checkTime(r[clock],p+".time");unique(r.supersedes,p+".supersedes");
      for(const id of r.supersedes){
        const prior=map.get(id);
        if(!prior||field(prior)!==field(r)||prior[clock]>=r[clock])fail(p,"invalid supersession");
        if(p==="observations"&&r.completeness==="partial"&&prior!.completeness==="complete")fail(p,"partial cannot supersede complete");
        if(p==="decisions"&&r.status!=="accepted"&&prior!.status==="accepted")fail(p,"proposal cannot supersede owner decision");
        if(p==="development"&&["unknown","proposed"].includes(r.status)&&["observed","delivered","released"].includes(prior!.status))fail(p,"unverified event cannot supersede evidence");
      }
    }
  };
  for(const o of m.observations){
    subject(o.subject,"observation.subject");source(o.source,"observation.source");
    const op=ops.get(o.scan);if(!op||!["complete","partial"].includes(op.outcome)||!op.scope.includes(o.source.repository)||op.at<o.observed_at||o.completeness!==op.outcome)fail("observation.scan","inconsistent scan");
    if(o.subject.kind==="repository"&&(o.source.repository!==o.subject.id||!op!.scope.includes(o.subject.id)||(op!.coverage&&!op!.coverage.seen.includes(o.subject.id))))fail("observation.subject","not in scan scope");
    if(o.field==="archived"&&o.value!==null&&typeof o.value!=="boolean")fail("observation.value","archived requires boolean");
    if(o.field!=="archived"&&o.value!==null&&typeof o.value!=="string")fail("observation.value","requires text");
    if(o.field==="visibility"&&o.value!==null&&!["public","private","internal"].includes(o.value))fail("observation.value","invalid visibility");
    if(o.field==="default_branch"&&o.value!==null)checkRef("refs/heads/"+o.value,"observation.value");
  }
  history(m.observations,r=>key(r.subject)+":"+r.field,"observed_at","observations");
  for(const d of m.decisions){
    subject(d.subject,"decision.subject");
    if(d.status==="accepted"&&(d.actor!=="owner"||!d.approval_reference))fail("decision","owner approval reference required");
    if(d.field==="lifecycle"&&!["active","retired","legacy","historical","unknown"].includes(d.value))fail("decision.value","invalid lifecycle");
    if(d.field==="membership"&&(!projects.has(d.value)||d.subject.kind!=="repository"))fail("decision.value","invalid membership");
  }
  history(m.decisions,r=>key(r.subject)+":"+r.field,"at","decisions");
  const relationshipIndex=index(m.relationships);
  for(const r of m.relationships){
    subject(r.source,"relationship.source");subject(r.target,"relationship.target");unique(r.evidence,"relationship.evidence");
    if(r.kind==="member_of"&&(r.source.kind!=="repository"||r.target.kind!=="project"))fail("relationship","membership direction");
    if(r.evidence.some((id:string)=>!obs.has(id)))fail("relationship.evidence","unknown observation");
    if(r.status!=="proposed"&&!r.evidence.length)fail("relationship","evidence required");
    if(r.status==="owner_confirmed"){
      const d=dec.get(r.decision);if(!d||d.status!=="accepted"||r.kind!=="member_of"||key(d.subject)!==key(r.source)||d.field!=="membership"||d.value!==r.target.id)fail("relationship","matching owner membership decision required");
    }else if(r.decision!==undefined)fail("relationship","unexpected decision");
    if(r.proposal!==undefined){
      const p=relationshipIndex.get(r.proposal);
      if(r.status!=="owner_confirmed"||!p||p.status!=="proposed"||p.kind!==r.kind||key(p.source)!==key(r.source)||key(p.target)!==key(r.target)||!eq([...p.evidence].sort(order),[...r.evidence].sort(order)))fail("relationship","invalid proposal link");
    }
  }
  for(const d of m.development){
    subject(d.subject,"development.subject");if(d.source)source(d.source,"development.source");if(d.ref)checkRef(d.ref,"development.ref");
    if(["observed","delivered","released"].includes(d.status)&&!d.source)fail("development","source required");
    if(["delivered","released"].includes(d.status)&&(!d.commit||d.actor!=="provider"))fail("development","provider evidence and commit required");
    if(d.status==="released"&&(d.kind!=="release"||d.source?.kind!=="release"||!d.version))fail("development","release locator and version required");
  }
  history(m.development,r=>key(r.subject)+":"+r.kind,"at","development");
}
export function append(base:unknown, additions:Partial<Pick<Memory,typeof collections[number]>>, expectedRevision:string, actualRevision:string):Memory {
  if(!sha.test(expectedRevision)||expectedRevision!==actualRevision)fail("revision","stale base");
  validate(base);
  if(!isObject(additions))fail("append","plain object required");
  for(const k of Reflect.ownKeys(additions)){if(typeof k!=="string"||!collections.includes(k as any))fail("append","only record collections");const d=Object.getOwnPropertyDescriptor(additions,k);if(!d||!("value" in d)||!Array.isArray(d.value))fail("append","arrays required");shape(d!.value,(schema.properties as Obj)[k],"append."+k);}
  const next={...base} as Memory;
  for(const c of collections) next[c]=[...base[c],...(additions[c]??[])];
  validate(next);
  return structuredClone(next);
}
function current(rows:Obj[],field:(r:Obj)=>string,clock:string,asOf:string,maxAgeMs:number,value:(r:Obj)=>any=(r)=>own(r,"value")?r.value:r.status){
  const visible=rows.filter(r=>r[clock]<=asOf);
  const replaced=new Set(visible.flatMap(r=>r.supersedes));
  const groups=new Map<string,Obj[]>();
  for(const r of visible.filter(r=>!replaced.has(r.id))){const k=field(r);groups.set(k,[...(groups.get(k)??[]),r]);}
  return [...groups.entries()].sort(([a],[b])=>order(a,b)).map(([k,rs])=>{
    const values=rs.map(value);
    return {key:k,conflict:values.some(v=>!eq(v,values[0])),records:rs.sort((a,b)=>order(a.id,b.id)).map(r=>({...r,stale:Date.parse(asOf)-Date.parse(r[clock])>maxAgeMs}))};
  });
}
export function project(input:unknown, sourceRevision:string, asOf:string, maxAgeMs:number, destination:"private"):Obj {
  if(destination!=="private")fail("projection","private destination required");
  if(!sha.test(sourceRevision))fail("projection","invalid source revision");
  checkTime(asOf,"projection.asOf");
  if(!Number.isSafeInteger(maxAgeMs)||maxAgeMs<0)fail("projection","invalid freshness window");
  validate(input);
  const m=input;
  const sorted=(a:Obj[])=>[...a].sort((x,y)=>order(x.id,y.id));
  const accepted=m.decisions.filter(r=>r.status==="accepted");
  const owner=current(accepted,r=>key(r.subject)+":"+r.field,"at",asOf,maxAgeMs);
  const ownerCurrent=new Set(owner.flatMap(g=>g.records.map(r=>r.id)));
  const output={schema_version:1,classification:"private",installation_id:m.installation.id,source_revision:sourceRevision,generated_at:asOf,coverage:sorted(m.operations.filter(r=>r.at<=asOf)),repositories:sorted(m.repositories),projects:sorted(m.projects),relationships:sorted(m.relationships).map(r=>({...r,confirmation_current:r.status==="owner_confirmed"?ownerCurrent.has(r.decision):null})),observed:current(m.observations,r=>key(r.subject)+":"+r.field,"observed_at",asOf,maxAgeMs),owner,proposals:sorted(m.decisions.filter(r=>r.status==="proposed"&&r.at<=asOf)),development:current(m.development,r=>key(r.subject)+":"+r.kind,"at",asOf,maxAgeMs,r=>({status:r.status,version:r.version??null,commit:r.commit??null,ref:r.ref??null,source:r.source??null}))};
  return structuredClone(canon(output));
}
