import { readFileSync,writeFileSync,mkdirSync,lstatSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
// Explicit inventory, never recursively package an adopter workspace.
export const FILES=["VERSION","package.json","src/memory/core.ts","src/memory/schema.json","src/discovery/github.ts","src/discovery/refresh.ts","src/mapping/core.ts","src/agent/core.ts","src/dashboard/model.ts","src/integration/core.ts","src/installation/core.ts","src/installation/github.ts","src/installation/journal.ts","dashboard/viewer.html","dashboard/viewer.css","dashboard/viewer.js","tools/build-dashboard.mjs","tools/package-installation.mjs","installation/README.md"];
export function packageCandidate(root,out,source){
  if(!/^[0-9a-f]{40}$/.test(source))throw Error("source pin required");
  mkdirSync(out,{recursive:false,mode:0o700});const inventory=[];
  for(const path of FILES){const from=join(root,path),st=lstatSync(from);if(!st.isFile()||st.isSymbolicLink())throw Error("package input must be regular file");const body=readFileSync(from);const to=join(out,path);mkdirSync(join(to,".."),{recursive:true});writeFileSync(to,body,{flag:"wx"});inventory.push({path,sha256:createHash("sha256").update(body).digest("hex")});}
  writeFileSync(join(out,"PACKAGE.json"),JSON.stringify({source_commit:source,product_version:"v0.0.0.9",status:"development_candidate_not_release",adopter_data:false,license_approval:false,files:inventory},null,2)+"\n",{flag:"wx"});
  return inventory;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)packageCandidate(process.cwd(),process.argv[2],process.argv[3]);
