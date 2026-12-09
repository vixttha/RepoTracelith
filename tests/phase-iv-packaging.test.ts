import test,{before,after} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync,readdirSync,existsSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {pathToFileURL} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {packageCandidate,FILES} from "../tools/package-installation.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
let dir,a,b,source,manifest;
const read=(root,p)=>readFileSync(join(root,p));
const paths=(root,p="")=>readdirSync(join(root,p),{withFileTypes:true}).flatMap(e=>e.isDirectory()?paths(root,p+e.name+"/"):[p+e.name]).sort();
before(()=>{dir=mkdtempSync(join(tmpdir(),"rt-pack-"));a=join(dir,"a");b=join(dir,"b");source=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();packageCandidate(process.cwd(),a,source);packageCandidate(process.cwd(),b,source);manifest=JSON.parse(read(a,"package-manifest.json"));});
after(()=>{if(dir)rmSync(dir,{recursive:true,force:true});});
test("PACK-001 shared version authority",async()=>{
 const meta=JSON.parse(read(a,"package.json")),version=read(a,"VERSION").toString().trim();
 assert.equal(meta.product_version,version);assert.equal(manifest.product_version,version);assert.equal(manifest.npm_version,meta.version);
 assert.equal(meta.version,version==="v0.0.1"?"0.0.1":"0.0.0-"+version.split(".").at(-1));
 const {VERSION}=await import("../src/installation/core.ts");assert.equal(VERSION,version);
 const {initialMemory}=await import("../src/installation/core.ts");const plan=initialMemory({repository:"github.com:999",sourceRepository:"github.com:888",sourceCommit:source,scope:[],approvalReference:"synthetic",schemaVersion:2});assert.equal(plan.memory.legacy.installation.product_version,version);assert.equal(plan.memory.legacy.installation.source_commit,source);
});
test("PACK-002 pinned inventory and usable scripts",()=>{
 assert.deepEqual(manifest.files.map(x=>x.path),FILES);
 for(const f of manifest.files){const original=execFileSync("git",["show",source+":"+f.path]);assert.equal(hash(original),f.source_sha256);assert.equal(hash(read(a,f.path)),f.sha256);if(!f.generated)assert.equal(f.source_sha256,f.sha256);}
 assert.deepEqual(Object.keys(JSON.parse(read(a,"package.json")).scripts),["build:dashboard"]);
 assert.ok(!existsSync(join(a,"tools/package-installation.mjs")));
});
test("PACK-003 approved license included without publication",()=>{
 assert.equal(manifest.license_approval,true);assert.equal(manifest.license,"PolyForm Strict 1.0.0");assert.equal(manifest.distribution_authorized,false);
 assert.equal(JSON.parse(read(a,"package.json")).license,"SEE LICENSE IN LICENSE");
 const license=read(a,"LICENSE");assert.deepEqual(license,execFileSync("git",["show",source+":LICENSE"]));assert.equal(execFileSync("git",["rev-parse",source+":LICENSE"],{encoding:"utf8"}).trim(),"90abd0e6c64a135f42451762337a397bf27f4862");
 assert.match(read(a,"docs/RIGHTS.md").toString(),/PolyForm Strict 1\.0\.0 selected by the owner/);
});
test("PACK-004 reproducible extracted bytes",()=>{
 assert.deepEqual(paths(a),paths(b));for(const p of paths(a))assert.equal(hash(read(a,p)),hash(read(b,p)),p);
 assert.equal(hash(read(a,"dashboard/repotracelith.html")),manifest.generated[0].sha256);
 assert.match(read(a,"dashboard/repotracelith.html").toString(),/connect-src 'none'/);
});
test("PACK-005 exact allowlist and dependency isolation",()=>{
 assert.deepEqual(paths(a),[...FILES,"package-manifest.json","dashboard/repotracelith.html"].sort());
 assert.equal(new Set(paths(a).map(p=>p.toLowerCase())).size,paths(a).length,"case-insensitive paths must be unique");
 const p=JSON.parse(read(a,"package.json"));assert.equal(p.private,true);assert.equal(Object.keys(p.dependencies??{}).length,0);
 assert.ok(paths(a).every(x=>!x.startsWith("tests/")&&!x.startsWith(".github/")&&!x.startsWith("state/")&&!x.startsWith("planning/")&&!x.includes("journal.json")));
 assert.ok(paths(a).every(x=>!read(a,x).includes("SYNTHETIC_PRIVATE_SENTINEL")));
});
test("PACK-006 documentation links and limitations",()=>{
 const readme=read(a,"README.md").toString();for(const m of readme.matchAll(/\]\(([^)]+)\)/g))if(!m[1].includes("://"))assert.ok(existsSync(join(a,m[1].split("#")[0]||"README.md")),m[1]);
 assert.match(readme,/pre-adoption evaluation/);assert.match(read(a,"docs/PRODUCT.md").toString(),/Unqualified/);assert.match(read(a,"docs/PRODUCT.md").toString(),/Recover rather than retry/);
});
test("PACK-007 clean-room package runtime without Git checkout",()=>{
 assert.ok(!existsSync(join(a,".git")));
 const script=`import { initialMemory } from "./src/installation/core.ts";import { queryIntelligence } from "./src/agent/intelligence.ts";import { openPortfolio } from "./src/integration/core.ts";import { exportRich } from "./src/dashboard/export.ts";import { stageMetadata } from "./src/integration/metadata.ts";import assert from "node:assert/strict";const revision="a".repeat(40),at="2026-02-01T00:00:00.000Z";const p=initialMemory({repository:"github.com:999",sourceRepository:"github.com:888",sourceCommit:revision,scope:["github.com:101"],approvalReference:"synthetic",schemaVersion:2});const q=queryIntelligence(p.memory,revision,{kind:"overview",at,maxAgeMs:0});assert.equal(q.result.repositories.total,1);assert.equal(queryIntelligence(p.memory,revision,{kind:"activity",at,maxAgeMs:0}).result.repositories.total,1);assert.equal(exportRich(p.memory,revision,at,0,"private").revision,revision);assert.equal(typeof openPortfolio,"function");assert.equal(typeof stageMetadata,"function");const v3=initialMemory({repository:"github.com:999",sourceRepository:"github.com:888",sourceCommit:revision,scope:["github.com:101"],approvalReference:"synthetic",schemaVersion:3});assert.equal(queryIntelligence(v3.memory,revision,{kind:"handoff",at,maxAgeMs:0}).result.available,true);assert.equal(exportRich(v3.memory,revision,at,0,"private").revision,revision);const {exportDashboard}=await import("./src/dashboard/v3-export.ts");assert.equal(JSON.parse(exportDashboard(v3.memory,revision,at,0,"private",at).json).format,3);`;
 execFileSync(process.execPath,["--input-type=module","-e",script],{cwd:a,stdio:"pipe"});
});
test("PACK-008 candidate manifest and separate authorization",()=>{
 assert.equal(manifest.source_commit,source);assert.equal(manifest.status,"development_candidate_not_release");assert.equal(manifest.adopter_data,false);assert.equal(manifest.distribution_authorized,false);
 assert.match(read(a,"docs/STACK.md").toString(),/owner selection unrecorded/);
 const dev=JSON.parse(read(a,"package.json")).development_revision;if(dev){assert.equal(manifest.development_revision,dev);assert.throws(()=>packageCandidate(process.cwd(),join(dir,"release"),source,"release"),/development revision/);return;}
 const release=join(dir,"release");packageCandidate(process.cwd(),release,source,"release");const m=JSON.parse(read(release,"package-manifest.json"));assert.equal(m.status,"release_package");assert.equal(m.distribution_authorized,null);assert.equal(m.product_version,"v0.0.1");assert.equal(m.source_commit,source);assert.equal(m.adopter_data,false);assert.deepEqual(m.files,manifest.files);assert.deepEqual(m.generated,manifest.generated);assert.deepEqual(paths(release),paths(a));for(const p of paths(a).filter(p=>p!=="package-manifest.json"))assert.deepEqual(read(release,p),read(a,p));assert.throws(()=>packageCandidate(process.cwd(),join(dir,"invalid"),source,"invalid"));
});

test("DEC-01 packaged Markdown navigation and version distinction",()=>{
 const anchors=text=>new Set([...text.matchAll(/^#{1,6} (.+)$/gm)].map(m=>m[1].toLowerCase().replace(/[^\w\- ]/g,"").replaceAll(" ","-")));
 let count=0;for(const path of FILES.filter(x=>x.endsWith(".md")))for(const m of read(a,path).toString().matchAll(/\]\(([^)]+)\)/g)){
  if(m[1].includes("://"))continue;const [target,fragment]=m[1].split("#"),dest=target?join(dirname(join(a,path)),target):join(a,path);
  assert.ok(existsSync(dest),path+" -> "+m[1]);if(fragment)assert.ok(anchors(readFileSync(dest,"utf8")).has(fragment),path+" -> "+m[1]);count++;
 }
 assert.ok(count>=15);const meta=JSON.parse(read(a,"package.json"));assert.ok(read(a,"README.md").toString().includes("Current source: development revision "+meta.development_revision));assert.equal(manifest.development_revision,meta.development_revision);
});
test("DEC-02 exact documented current candidate example from extracted package",async()=>{
 const doc=read(a,"docs/PRODUCT.md").toString(),section=doc.split("## Current candidate walkthrough")[1],script=section.match(/\x60\x60\x60js\n([\s\S]*?)\n\x60\x60\x60/)[1];
 const demo=join(a,"candidate-demo.mjs"),snapshot=join(a,"candidate-demo.json");
 try{writeFileSync(demo,script,{flag:"wx"});assert.equal(execFileSync(process.execPath,[demo],{cwd:a,encoding:"utf8"}).trim(),"Candidate demo: 17 queries, 1 scoped repository, format 3, no write authority");const parsed=JSON.parse(readFileSync(snapshot,"utf8"));assert.equal(parsed.format,3);assert.equal(parsed.classification,"private");const {parseV3,V3_VIEWS}=await import(pathToFileURL(join(a,"src/dashboard/v3-model.js")).href);const model=await parseV3(readFileSync(snapshot,"utf8"),hash);assert.equal(model.schema_version,3);assert.equal(model.base.source_revision,"a".repeat(40));assert.equal(V3_VIEWS.length,12);assert.equal(new Set([...Object.keys(model.base.views),...Object.keys(model.views)]).size,12);}
 finally{rmSync(demo,{force:true});rmSync(snapshot,{force:true});}
});

test("DEC-03 preserved runtime and original generation evidence",()=>{
 const baseline="621034ea453a52917dec43f5967d56ddb8390249";
 const diff=execFileSync("git",["diff","--name-only",baseline,source,"--","src/","dashboard/viewer.html","dashboard/viewer.css","dashboard/viewer.js","dashboard/rich-view.js","dashboard/v3-view.js","tools/package-installation.mjs","tools/build-dashboard.mjs","LICENSE","VERSION",".github/workflows/arch-observation.yml","docs/README-DESIGN.md"],{encoding:"utf8"}).trim();
 assert.equal(diff,"","documentation completion must preserve runtime and historical design");
 const plan=execFileSync("git",["show",source+":planning/v0.0.1.9.md"],{encoding:"utf8"});
 const ideas=[...plan.matchAll(/^- \*\*(IDEA-\d{6}) — /gm)].map(m=>m[1]),criteria=[...plan.matchAll(/^\| (FEAT-\d{6})\.(\d+) \(/gm)];
 assert.equal(ideas.length,14);assert.equal(new Set(ideas).size,14);
 assert.equal(criteria.length,42);assert.equal(new Set(criteria.map(m=>m[1])).size,15);assert.equal(new Set(criteria.map(m=>m[1]+"."+m[2])).size,42);
 assert.equal((plan.match(/\| ordinary \|$/gm)??[]).length,39);assert.equal((plan.match(/\| bounded \|$/gm)??[]).length,2);assert.equal((plan.match(/\| open \|$/gm)??[]).length,1);
});
