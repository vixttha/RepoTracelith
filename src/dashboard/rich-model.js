// Browser-safe validation of derived presentation data, never canonical authority.
export const VIEW_IDS=["overview","projects","repositories","development","timeline","relationships","advice","coverage"];
export const RICH_MAX=8*1024*1024;
const sha=/^[0-9a-f]{40}$/,hex=/^[0-9a-f]{64}$/,rid=/^github\.com:[1-9][0-9]{0,19}$/,uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const exact=(x,ks)=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const str=(s,n=65536)=>typeof s==="string"&&s.length<=n;
const clock=s=>typeof s==="string"&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s;
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const ok=(v)=>{if(!v)throw Error("Invalid rich snapshot");};
export function validateProjection(p){
  ok(exact(p,["installation_id","source_revision","generated_at","max_age_ms","pending","scope","views","graph","metrics","limitations"])&&uuid.test(p.installation_id)&&sha.test(p.source_revision)&&clock(p.generated_at)&&integer(p.max_age_ms)&&["none","not_applied","conflict","unknown"].includes(p.pending)&&Array.isArray(p.scope)&&p.scope.length<=10000&&p.scope.every(s=>typeof s==="string"&&rid.test(s))&&new Set(p.scope).size===p.scope.length);
  ok(exact(p.views,VIEW_IDS)&&Array.isArray(p.limitations)&&p.limitations.length<=20&&p.limitations.every(s=>str(s,1000)));
  ok(Array.isArray(p.metrics)&&p.metrics.length<=12&&p.metrics.every(m=>exact(m,["label","value"])&&str(m.label,80)&&(integer(m.value)||m.value===null)));
  const subjects=new Set(p.scope),projectIds=new Set();const rowIds=new Set();
  for(const id of ["repositories","projects"]){ok(Array.isArray(p.views[id]));for(const r of p.views[id]){ok(typeof r.id==="string"&&(id==="repositories"?typeof r.id==="string":uuid.test(r.id)));if(id==="projects"){ok(!projectIds.has(r.id));projectIds.add(r.id);subjects.add(r.id);}}}
  for(const id of VIEW_IDS){const rows=p.views[id];ok(Array.isArray(rows)&&rows.length<=10000);for(const r of rows){ok(exact(r,["id","title","summary","status","subjects","detail"])&&str(r.id,600)&&r.id.length>0&&str(r.title,500)&&str(r.summary,2000)&&str(r.status,100)&&Array.isArray(r.subjects)&&r.subjects.length<=10000&&r.subjects.every(s=>subjects.has(s))&&new Set(r.subjects).size===r.subjects.length&&str(r.detail));const key=id+":"+r.id;ok(!rowIds.has(key));rowIds.add(key);}}
  ok(exact(p.graph,["nodes","edges"])&&Array.isArray(p.graph.nodes)&&p.graph.nodes.length<=10000&&Array.isArray(p.graph.edges)&&p.graph.edges.length<=10000);
  const nodes=new Set();for(const n of p.graph.nodes){ok(exact(n,["id","label","kind"])&&str(n.id,200)&&str(n.label,500)&&["repository","project"].includes(n.kind)&&(n.kind==="repository"?p.scope.includes(n.id.slice(n.kind.length+1)):projectIds.has(n.id.slice(n.kind.length+1)))&&n.id.startsWith(n.kind+":")&&!nodes.has(n.id));nodes.add(n.id);}
  const edges=new Set();for(const e of p.graph.edges){ok(exact(e,["id","source","target","status","kind"])&&str(e.id,200)&&!edges.has(e.id)&&nodes.has(e.source)&&nodes.has(e.target)&&["proposed","observed","owner_confirmed","historical","disputed"].includes(e.status)&&str(e.kind,80));edges.add(e.id);}
  return p;
}
export async function parseRich(text,hash){
  ok(typeof text==="string"&&new TextEncoder().encode(text).byteLength<=RICH_MAX);
  const env=JSON.parse(text);ok(exact(env,["format","classification","sha256","projection"])&&env.format===2&&env.classification==="private"&&hex.test(env.sha256)&&typeof env.projection==="string");
  ok(await hash(env.projection)===env.sha256);
  return validateProjection(JSON.parse(env.projection));
}
export function filterRich(rows,q,status="all",subject="all"){const query=q.trim().toLowerCase();return rows.filter(r=>(subject==="all"||r.subjects.includes(subject))&&(status==="all"||r.status===status)&&(!query||[r.id,r.title,r.summary,...r.subjects].some(s=>s.toLowerCase().includes(query))));}
