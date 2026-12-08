import { writeFileSync,mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
// Explicit inventory, never recursively package an adopter workspace.
export const FILES=["VERSION","package.json","src/memory/core.ts","src/memory/schema.json","src/discovery/github.ts","src/discovery/refresh.ts","src/mapping/core.ts","src/agent/core.ts","src/dashboard/model.ts","src/integration/core.ts","src/integration/metadata.ts","src/installation/core.ts","src/installation/github.ts","src/installation/journal.ts","dashboard/viewer.html","dashboard/viewer.css","dashboard/viewer.js","tools/build-dashboard.mjs","tools/package-installation.mjs","installation/README.md","src/intelligence/collector.ts","intelligence/README.md","src/memory/history.ts","history/README.md","src/agent/intelligence.ts","intelligence/AGENT.md","src/dashboard/rich-model.js","src/dashboard/export.ts","dashboard/rich-view.js","dashboard/EXPERIENCE.md","src/synchronization/core.ts","synchronization/README.md"];
export function packageCandidate(root,out,source){
  if(!/^[0-9a-f]{40}$/.test(source))throw Error("source pin required");
  const git=args=>execFileSync("git",["-C",root,...args],{stdio:["ignore","pipe","pipe"],maxBuffer:8*1024*1024});
  if(git(["cat-file","-t",source]).toString().trim()!=="commit")throw Error("source must identify a commit");
  const version=git(["show",source+":VERSION"]).toString().trim();
  if(!/^(?:v0\.0\.0\.(?:9|[1-9][0-9]+)|v0\.0\.1)$/.test(version))throw Error("source version mismatch");
  mkdirSync(out,{recursive:false,mode:0o700});const inventory=[];
  for(const path of FILES){const entry=git(["ls-tree",source,"--",path]).toString().trim();if(!/^100644 blob [0-9a-f]{40}\t/.test(entry))throw Error("package input must be regular tracked file");const body=git(["show",source+":"+path]);const to=join(out,path);mkdirSync(join(to,".."),{recursive:true});writeFileSync(to,body,{flag:"wx"});inventory.push({path,sha256:createHash("sha256").update(body).digest("hex")});}
  writeFileSync(join(out,"PACKAGE.json"),JSON.stringify({source_commit:source,product_version:version,status:"development_candidate_not_release",adopter_data:false,license_approval:false,files:inventory},null,2)+"\n",{flag:"wx"});
  return inventory;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)packageCandidate(process.cwd(),process.argv[2],process.argv[3]);
