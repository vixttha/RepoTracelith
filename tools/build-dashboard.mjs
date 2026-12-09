import { readFileSync,writeFileSync,mkdirSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { createHash } from "node:crypto";
import { dirname } from "node:path";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const strip=(path,imports)=>stripTypeScriptTypes(read(path).replace(imports,"").replace(/^export /gm,""),{mode:"strip"});
const hash=s=>createHash("sha256").update(s).digest("base64");
export function buildViewer(testScript=""){
  const memory="const Memory=(()=>{const schema="+read("src/memory/schema.json")+";\n"+strip("src/memory/core.ts",/^import schema .*;\r?$/m)+"\nreturn {validate,project,append};})();";
  const mapping="const Mapping=(()=>{const {validate,project,append}=Memory;\n"+strip("src/mapping/core.ts",/^import .*;\r?$/m)+"\nreturn {buildMap};})();";
  const model="const Dashboard=(()=>{const {validate,project}=Memory;const {buildMap}=Mapping;\n"+strip("src/dashboard/model.ts",/^import .*;\r?$/gm)+"\nreturn {MAX_BYTES,parseSnapshot,filterRows};})();";
  const style=read("dashboard/viewer.css");
  const rich="const Rich=(()=>{"+read("src/dashboard/rich-model.js").replace(/^export /gm,"")+"\nreturn {parseRich,filterRich,validateProjection,VIEW_IDS,RICH_MAX};})();";
  const v3="const V3=(()=>{const {validateProjection,VIEW_IDS,RICH_MAX}=Rich;"+read("src/dashboard/v3-model.js").replace(/^import .*;\r?$/gm,"").replace(/^export /gm,"")+"\nreturn {parseV3,filterV3,activityBins};})();";
  const script=memory+"\n"+mapping+"\n"+model+"\n"+rich+"\n"+v3+"\n"+read("dashboard/viewer.js")+"\n"+read("dashboard/rich-view.js")+"\n"+read("dashboard/v3-view.js")+"\n"+testScript;
  if(/<\/script/i.test(script)||/<\/style/i.test(style))throw Error("unsafe embedded source");
  const policy="default-src 'none'; script-src 'sha256-"+hash(script)+"'; style-src 'sha256-"+hash(style)+"'; connect-src 'none'; img-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  return read("dashboard/viewer.html").replace("__CSP__",policy).replace("__STYLE__",()=>style).replace("__SCRIPT__",()=>script);
}
if(process.argv[1]&&import.meta.url===new URL("file:"+process.argv[1]).href){const out=process.argv[2]??"dist/repotracelith.html";mkdirSync(dirname(out),{recursive:true});writeFileSync(out,buildViewer(),{flag:"wx"});console.log("Built offline viewer: "+out);}
