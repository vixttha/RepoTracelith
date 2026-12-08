import { writeFileSync,mkdirSync } from "node:fs";
import { fixture,id } from "./dashboard-fixture.mjs";
import { mock,request,revision,at,later } from "./intelligence-fixture.mjs";
import { collectIntelligence } from "../src/intelligence/collector.ts";
import { migrateV1,appendBatch } from "../src/memory/history.ts";
import { exportRich } from "../src/dashboard/export.ts";
export async function demo(hostile=false){const f=fixture();f.memory.projects.push({id:id(3),title:hostile?"<img src=x onerror=alert(1)>":"Project Nova"});const h=appendBatch(migrateV1(JSON.stringify(f.memory)),await collectIntelligence(request(),mock().transport),revision,revision,at);return exportRich(h,revision,later,86400000,"private").json;}
if(process.argv[1]?.endsWith("experience-fixture.mjs")){mkdirSync("dist",{recursive:true});writeFileSync("dist/synthetic-portfolio.json",await demo(),{flag:"wx"});}
