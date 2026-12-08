import { readFileSync } from "node:fs";
import { normalize } from "../src/discovery/github.ts";
const rows=JSON.parse(readFileSync(new URL("./adapter-fixtures.json",import.meta.url),"utf8"));
console.log(JSON.stringify(rows.map(normalize)));
