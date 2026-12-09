import { writeFileSync,mkdirSync,readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join,resolve } from "node:path";
import { pathToFileURL } from "node:url";
// Explicit pinned inventory; release packaging is a caller-declared mode, never publication.
export const FILES=["VERSION","package.json","LICENSE","src/memory/core.ts","src/memory/schema.json","src/discovery/github.ts","src/discovery/refresh.ts","src/mapping/core.ts","src/agent/core.ts","src/dashboard/model.ts","src/integration/core.ts","src/integration/metadata.ts","src/installation/core.ts","src/installation/github.ts","src/installation/journal.ts","dashboard/viewer.html","dashboard/viewer.css","dashboard/viewer.js","tools/build-dashboard.mjs","installation/README.md","src/intelligence/collector.ts","intelligence/README.md","src/memory/history.ts","src/memory/advanced.ts","history/README.md","src/agent/intelligence.ts","src/agent/deep.ts","intelligence/AGENT.md","src/dashboard/rich-model.js","src/dashboard/export.ts","dashboard/rich-view.js","dashboard/v3-view.js","src/dashboard/v3-model.js","src/dashboard/v3-export.ts","dashboard/EXPERIENCE.md","src/synchronization/core.ts","synchronization/README.md","README.md","docs/PRODUCT.md","docs/RIGHTS.md","docs/STACK.md"];
const hash=body=>createHash("sha256").update(body).digest("hex");
export function packageCandidate(root,out,source,mode="candidate"){
  if(!["candidate","release"].includes(mode))throw Error("invalid package mode");
  if(!/^[0-9a-f]{40}$/.test(source))throw Error("source pin required");
  root=resolve(root);out=resolve(out);
  const git=args=>execFileSync("git",["-C",root,...args],{stdio:["ignore","pipe","pipe"],maxBuffer:8*1024*1024});
  if(git(["cat-file","-t",source]).toString().trim()!=="commit")throw Error("source must identify a commit");
  const version=git(["show",source+":VERSION"]).toString().trim();
  const checkpoint=/^v0\.0\.0\.([1-9][0-9]*)$/.exec(version);
  if(!checkpoint&&version!=="v0.0.1")throw Error("source version mismatch");
  if(mode==="release"&&checkpoint)throw Error("release packaging requires product version");
  const npmVersion=checkpoint?"0.0.0-"+checkpoint[1]:"0.0.1";
  const meta=JSON.parse(git(["show",source+":package.json"]).toString("utf8"));
  if(meta.development_revision!==undefined&&(typeof meta.development_revision!=="string"||!/^v0\.0\.1\.[1-9][0-9]*$/.test(meta.development_revision)||version!=="v0.0.1"))throw Error("invalid development revision");
  if(mode==="release"&&meta.development_revision)throw Error("development revision cannot be release packaged");
  if(meta.version!==npmVersion||meta.product_version!==version||meta.private!==true||meta.license!=="SEE LICENSE IN LICENSE"||Object.keys(meta.dependencies??{}).length||Object.keys(meta.devDependencies??{}).length)throw Error("package metadata or dependencies mismatch");
  mkdirSync(out,{recursive:false,mode:0o700});const inventory=[];
  for(const path of FILES){
    const entry=git(["ls-tree",source,"--",path]).toString().trim();if(!/^100644 blob [0-9a-f]{40}\t/.test(entry))throw Error("package input must be regular tracked file");
    const original=git(["show",source+":"+path]);
    // The extracted package has no unavailable development test commands.
    const body=path==="package.json"?Buffer.from(JSON.stringify({...meta,scripts:{"build:dashboard":"node tools/build-dashboard.mjs"}},null,2)+"\n"):original;
    const to=join(out,path);mkdirSync(join(to,".."),{recursive:true});writeFileSync(to,body,{flag:"wx"});
    inventory.push({path,sha256:hash(body),source_sha256:hash(original),generated:path==="package.json"});
  }
  const viewer="dashboard/repotracelith.html";
  execFileSync(process.execPath,[join(out,"tools/build-dashboard.mjs"),join(out,viewer)],{cwd:out,stdio:["ignore","pipe","pipe"]});
  const generated=[{path:viewer,sha256:hash(readFileSync(join(out,viewer)))}];
  writeFileSync(join(out,"package-manifest.json"),JSON.stringify({source_commit:source,product_version:version,...(meta.development_revision?{development_revision:meta.development_revision}:{}),npm_version:npmVersion,status:mode==="release"?"release_package":"development_candidate_not_release",adopter_data:false,license:"PolyForm Strict 1.0.0",license_approval:true,distribution_authorized:mode==="release"?null:false,files:inventory,generated},null,2)+"\n",{flag:"wx"});
  return inventory;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)packageCandidate(process.cwd(),process.argv[2],process.argv[3],process.argv[4]);
