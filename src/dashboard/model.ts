import { validate, project } from "../memory/core.ts";
import { buildMap } from "../mapping/core.ts";
export const MAX_BYTES=8*1024*1024;
export function readSnapshot(raw:unknown){
  if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("invalid snapshot");
  const s=raw as Record<string,any>;
  const fields=["format","classification","source_revision","generated_at","max_age_ms","memory"];
  if(Object.keys(s).length!==fields.length||fields.some(k=>!Object.hasOwn(s,k))||s.format!==1||s.classification!=="private")throw Error("invalid private snapshot envelope");
  if(typeof s.source_revision!=="string"||!/^[0-9a-f]{40}$/.test(s.source_revision)||typeof s.generated_at!=="string"||!Number.isSafeInteger(s.max_age_ms)||s.max_age_ms<0)throw Error("invalid snapshot metadata");
  validate(s.memory);
  const v=project(s.memory,s.source_revision,s.generated_at,s.max_age_ms,"private");
  const graph=buildMap(s.memory,s.source_revision,s.generated_at,s.max_age_ms,"private");
  const observed=new Map(v.observed.map((g:any)=>[g.key,g]));
  const owner=new Map(v.owner.map((g:any)=>[g.key,g]));
  const dev=new Map<string,any[]>();
  for(const g of v.development){const key=g.key.slice(0,g.key.lastIndexOf(":"));dev.set(key,[...(dev.get(key)??[]),g]);}
  const latest=new Map<string,any>();
  for(const op of [...v.coverage].sort((a,b)=>a.at<b.at?-1:a.at>b.at?1:a.id<b.id?-1:1)){
    for(const id of op.scope)latest.set(id,op);
  }
  const rows=graph.nodes.map(n=>{
    const metadata=["name","description","visibility","archived","default_branch"].map(field=>({field,group:observed.get(n.id+":"+field)??null}));
    const decisions=["lifecycle","priority","membership"].map(field=>({field,group:owner.get(n.id+":"+field)??null}));
    const scan=latest.get(n.record_id);
    const coverage=n.kind==="project"?"not_applicable":scan?.coverage?(scan.coverage.unknown.includes(n.record_id)?"unknown":"seen"):"unspecified";
    return {...n,coverage,scan:scan??null,metadata,decisions,development:dev.get(n.id)??[],has_stale:metadata.some(x=>x.group?.records.some((r:any)=>r.stale)),has_conflict:metadata.some(x=>x.group?.conflict)||decisions.some(x=>x.group?.conflict)||(dev.get(n.id)??[]).some(g=>g.conflict)};
  });
  const registered=new Set(v.repositories.map(r=>r.id));
  const scope=s.memory.scope.repositories.map((id:string)=>{
    const op=latest.get(id);
    return {id,registered:registered.has(id),coverage:op?.coverage?(op.coverage.unknown.includes(id)?"unknown":"seen"):"unspecified",scan:op??null};
  });
  return structuredClone({installation:v.installation_id,revision:v.source_revision,generated_at:v.generated_at,max_age_ms:s.max_age_ms,rows,graph,scope,coverage:v.coverage,summary:{repositories:v.repositories.length,projects:v.projects.length,relationships:graph.edges.length,unknown:scope.filter(x=>x.coverage==="unknown").length,unspecified:scope.filter(x=>x.coverage==="unspecified").length,stale:rows.filter(x=>x.has_stale).length,conflicts:rows.filter(x=>x.has_conflict).length}});
}
export function parseSnapshot(text:string){
  if(typeof text!=="string"||new TextEncoder().encode(text).byteLength>MAX_BYTES)throw Error("snapshot size limit");
  return readSnapshot(JSON.parse(text));
}
export function filterRows(rows:any[],query:string,kind:string){
  if(!["all","repository","project"].includes(kind))throw Error("unknown filter");
  const q=query.trim().toLowerCase();
  return rows.filter(r=>(kind==="all"||r.kind===kind)&&(!q||[r.label,r.record_id,...r.aliases].some(x=>x.toLowerCase().includes(q))));
}
