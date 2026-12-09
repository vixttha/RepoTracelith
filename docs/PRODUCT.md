# RepoTracelith operation and recovery — official release and current source

The v0.0.1 first complete product is verified for ordinary pre-adoption evaluation. The [official v0.0.1 release](https://github.com/vixttha/RepoTracelith/releases/tag/v0.0.1) remains frozen at its original source revision; this source guide can evolve independently. A pre-adoption candidate build is not a published release. No live installation, production upgrade, publication, or source repository mutation is authorized by this guide.

## Quickstart — frozen official v0.0.1

1. For offline evaluation, use the packaged dashboard/repotracelith.html and a fictional snapshot. Open the file directly, select a private-classified synthetic JSON snapshot, verify the revision, and use the eight views. Clear the viewer before switching datasets.
2. For runtime evaluation, use Node.js 24 from the extracted package directory. Read VERSION and package-manifest.json; check the pinned source commit and SHA-256 inventory. No npm dependencies are required. Do not install through npm: its package is private.
3. The private-installation protocol requires a distinct initialized private repository, a stable provider ID, independent installation UUID, explicit scope and upstream source pin. Select schemaVersion: 2 for fresh v2 memory; legacy callers may use schema 1. Actual adoption is separate from product publication. The host must verify source and target identity and owner approval.
4. Use openPortfolio.query for overview, project, development, work, compare, resume and advice; use plan and sync for bounded source collection, and richSnapshot for private export. A read-only host lacks a persistence port. The older inspect/map/advise/snapshot methods are legacy compatibility paths and omit v2 evidence.
5. An authorized host write port can call metadata for repository registration, project creation, evidence-bound membership proposal, explicit acceptance and lifecycle changes, or priority for owner priority decisions. An accepted membership requires a prior proposal. A proposal may cite an existing legacy observation ID or the repository identity evidence ID exposed by the v2 overview and snapshot. For a rich ID, the compatibility observation is materialized only from the exact complete, already recorded repository receipt; its deterministic ID and source locator are checked against that receipt. No additional provider scan, automatic confirmation or history rewrite occurs. No automatic confirmation, scope expansion, or source writes.

## Try a first query

Use Node.js 24 in the extracted official package or the exact release source checkout. For the offline viewer walkthrough, follow the [source homepage instructions](../README.md#try-the-offline-dashboard). Create a new file named `demo.mjs` in the package or source root. This fictional example creates schema v2 memory in process, without creating a repository or making network requests.

```js
import { initialMemory } from "./src/installation/core.ts";
import { queryIntelligence } from "./src/agent/intelligence.ts";

const revision = "b2d38b302b0f7d832e40ee718fe1cb9bd0626375";
const { memory } = initialMemory({
  repository: "github.com:999",
  sourceRepository: "github.com:888",
  sourceCommit: revision,
  scope: ["github.com:101"],
  approvalReference: "fictional demo",
  schemaVersion: 2
});

const overview = queryIntelligence(memory, revision, {
  kind: "overview",
  at: "2026-12-08T00:00:00.000Z",
  maxAgeMs: 0
});
console.log(overview.result.repositories.total);
```

```sh
node demo.mjs
```

Expected output: `1` (one scoped repository, not a completed scan). See the [agent query contract](../intelligence/AGENT.md) for evidence and uncertainty semantics. Delete only the disposable demo file when done.

## Verify the official download

Obtain the [ZIP](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip) and [checksum](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip.sha256). The archive excludes private memory and the source-only demo fixture.

Verify the archive before extracting. From the directory containing both downloaded files:

**Linux or Git Bash**

```sh
sha256sum -c repotracelith-v0.0.1.zip.sha256
```

**PowerShell**

```powershell
(Get-FileHash repotracelith-v0.0.1.zip -Algorithm SHA256).Hash.ToLower()
```

Compare the displayed hash with the checksum file and the recorded release digest:

```text
0422e06b7308a50e213854fcf154bd4708de16a5ce8f7a781fb4f18e84990889
```

A matching digest verifies bytes, not independent producer authenticity. Inside the package, `package-manifest.json` identifies the exact source and per-file hashes. The published package is pinned to [the v0.0.1 release commit](https://github.com/vixttha/RepoTracelith/commit/b2d38b302b0f7d832e40ee718fe1cb9bd0626375); this evolving source README and the frozen release README may differ.

## Data and host boundaries

| Format | Intended use |
| --- | --- |
| Canonical v1 | Legacy memory and explicit migration input |
| Canonical v2 | Rich history, queries and synchronization |
| Canonical v3 (current source) | Advanced memory, checkpoints and handoffs; explicit migration |
| Derived dashboard formats 1 and 2 | Offline viewing only; never canonical input |
| Derived dashboard format 3 (current source) | Twelve offline workspaces; never canonical input |

Canonical state belongs in `state/memory.json` on the dedicated private `RepoTracelith` branch. The installer does not provision repositories or change visibility. Never substitute a non-force ref update for exact-head compare-and-swap. Missing evidence does not prove deletion; incomplete scans must not erase complete observations.

The offline demo is a small first action, not a full regression or live installation. The release's 198 distinct tests ran on the development candidate, merge preview and integrated main (594 executions). Privacy checks address the known credential patterns and fixtures; they do not certify absence of every possible secret. [Merge evidence](https://github.com/vixttha/RepoTracelith/actions/runs/48194742508) · [Published asset readback](https://github.com/vixttha/RepoTracelith/actions/runs/48211810965).

## Host capability matrix

| Host | Canonical read | Runtime execution | Write port | Live qualification |
|---|---|---|---|---|
| ChatGPT.com | Connector-like read contract | Host dependent | Trusted host contract only; not supplied | Unqualified |
| Codex | Connector or shell contract | Host dependent | Trusted host contract only; not supplied | Unqualified |
| Claude Code | Connector or shell contract | Host dependent | Trusted host contract only; not supplied | Unqualified |
| Gemini | Authorized JSON/Markdown | Host dependent | Trusted host contract only | Unqualified |
| Antigravity | Authorized JSON/Markdown | Host dependent | Trusted host contract only | Unqualified |
| Other | Authorized JSON/Markdown | Node 24 optional | Trusted host contract only | Unqualified |

A connector-only host can inspect the exact authorized private revision and provide a bounded read-only explanation using canonical JSON and the documented contract. It must disclose missing mechanical capabilities rather than simulate persistence or claim verified runtime behavior.

## Recover rather than retry

If a write response is lost, reopen the same installation and inspect the durable journal via recover. A committed receipt requires exact candidate readback, original parent, canonical-only delta, and successful journal clear. A not-applied receipt may be discarded only with explicit resolution authority; a conflict needs investigation. Unknown means no trustworthy journal capability or unresolved information. Never force a ref, overwrite history or delete a stale lock while a writer may still be active.

The optional POSIX journal requires a trusted private persistent volume. Distributed locking, power-loss recovery and provider write adapters are not qualified. A GitHub Contents read is limited to 1 MiB; the canonical history and snapshot budget is 8 MiB. Narrow queries; do not discard evidence or silently widen scope.

## Upgrade

Retain the original installation version and source pin as provenance. The first authorized v2 sync migrates exact original v1 bytes, not an inferred reconstruction. Preserve old commits, verify a proposed migration against the exact head, and reconcile lost responses before retrying. No automatic live upgrade is provided. The v0.0.1 release does not establish live adoption. The read-only adapter and host-neutral installer remain available for authorized evaluation.

## Development revision v0.0.1.1

The product release remains v0.0.1. This checkpoint adds a portfolio briefing, cross-view dashboard subject filtering, explicit schedule-slot orchestration and a private portable query envelope. See [agent intelligence](../intelligence/AGENT.md), [dashboard](../dashboard/EXPERIENCE.md) and [synchronization](../synchronization/README.md). These are development additions, not contents of the original official release. Named-host qualification, live GitHub writes and actual scheduler installation remain unverified. The original 107-technique README design is retained; README HQ installation is pending its authorized distribution.

## Development revision v0.0.1.2

Deep Portfolio Intelligence adds activity, accomplishments, continuity, decisions and focus queries without changing canonical memory, the official product version or the published ZIP. See [agent query semantics](../intelligence/AGENT.md#development-revision-v0012). These queries use recorded evidence only; they cannot recover unrecorded coding tasks or approvals, infer exact event times from scans, or certify actual productivity. Provide explicit UTC window boundaries for daily/weekly reports. No live integration or named-host qualification is claimed.

## Development revision v0.0.1.3

Advanced Memory & Continuity introduces schema v3, eight structured memory record types, four read-only queries, explicit authorized migration and append-only persistence through the existing journal. See [memory format](../history/README.md), [agent queries](../intelligence/AGENT.md#development-revision-v0013) and [installation](../installation/README.md#development-revision-v0013). The official product release is unchanged. No live migration or host qualification is claimed.

## Development revision v0.0.1.4

Dashboard 2.0 introduces [format 3 offline presentation](../dashboard/EXPERIENCE.md#development-revision-v0014--dashboard-20), twelve workspaces, recorded activity charts, comparisons, memory search and continuity. Format 1 and 2 remain supported. No new canonical memory schema, external dependencies or live provider writes.

## Development revision v0.0.1.7

See [Universal Agent Adoption](../intelligence/AGENT.md#development-revision-v0017--universal-agent-adoption) for public discovery, four modes, six context profiles and bounded private context requests. Named hosts remain unqualified; no private deployment or write authority is implied.

## Current product architecture

Current source includes the completed v0.0.1.9 generation and v0.0.1.10 documentation refresh; it is not the frozen v0.0.1 ZIP. Three peers share a living map: the agent interprets evidence, the offline dashboard presents derived snapshots, and private Git memory preserves canonical records. The reusable public package stays separate from the authorized private installation. The implemented canonical root contains only state/memory.json on refs/heads/RepoTracelith; the early multi-directory proposal is historical. Canonical schemas 1–3 remain readable. TypeScript on Node.js 24, native HTML/CSS/JavaScript and validated Git JSON are the approved stack; no React, database or mandatory paid service. [Stack decision](STACK.md).

The collector reads explicitly scoped stable repository IDs and eight kinds: repository, branch, tag, release, issue, pull, tree, indicator. Memory retains prior complete evidence through incomplete access, conflicts and stale observations. The shared engine supports 17 queries and eight advanced record types. Four adoption modes and six profiles expose actual host facilities, not provider-based authority. Four synchronization modes coordinate bounded collection, not scheduler deployment. The dashboard reads formats 1–3; it is not an independent canonical store.

## Current candidate walkthrough

Use a disposable current source checkout or verified extracted development candidate, not the original official ZIP. Node.js 24 is sufficient inside the extracted candidate; no Git, credentials or npm installation is needed. Check VERSION, package.json and package-manifest.json (manifest in extracted package only). Verify the archive and manifest hashes against exact source and runner evidence. A digest establishes byte integrity, not producer authenticity. Create candidate-demo.mjs at the root:

```js
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { initialMemory } from "./src/installation/core.ts";
import { adoptionDiscovery, adoptionContext, queryIntelligence } from "./src/agent/intelligence.ts";
import { exportDashboard } from "./src/dashboard/v3-export.ts";
const revision = "a".repeat(40); // fictional, not the package source pin
const at = "2026-12-08T00:00:00.000Z";
const { memory } = initialMemory({
  repository: "github.com:999", sourceRepository: "github.com:888",
  sourceCommit: revision, scope: ["github.com:101"],
  approvalReference: "fictional demo", schemaVersion: 3
});
const discovery = adoptionDiscovery();
const context = adoptionContext(memory, revision, {
  format: 1, classification: "private", host: "Other", revision,
  profile: "orientation", at, maxAgeMs: 0
}, "unknown", {
  runtime: true, sourceRead: false, stage: false, writePort: false, active: true
});
assert.equal(discovery.queries.length, 17);
assert.equal(context.capabilities.write_authorized, false);
assert.equal(queryIntelligence(memory, revision, {kind:"overview",at,maxAgeMs:0}).result.repositories.total, 1);
const snapshot = exportDashboard(memory, revision, at, 0, "private", at, "unknown");
assert.equal(JSON.parse(snapshot.json).format, 3);
writeFileSync("candidate-demo.json", snapshot.json, {flag:"wx"});
console.log("Candidate demo: 17 queries, 1 scoped repository, format 3, no write authority");
```

Run `node candidate-demo.mjs`. In the extracted candidate open dashboard/repotracelith.html and select candidate-demo.json. In source, run npm run build:dashboard and open dist/repotracelith.html. This fictional unscanned scope has no verified provider facts; unknown coverage and recovery limitations are intentional. Explore command center, repositories and coverage, then clear. Delete only the two disposable demo files. The pure helper does not authenticate a host or initialize a repository. [Current dashboard guide](../dashboard/EXPERIENCE.md#current-workspace-guide).

## Daily operation and maintenance

1. Bind the authorized installation and obtain current revision, full private read grant and pending state.
2. Select orientation, portfolio, project, assignment, continuation or recovery; connector-only inspection is not runtime execution.
3. Distinguish observations and owner decisions, branches, tags, releases and recorded checkpoints. Unknown coverage is not deletion. Issue and pull conflicts suppress open-work advice for the disputed collection only.
4. Plan scoped collection with plan or automationPlan. Native preview is not persistence; sync or automationSync needs a trusted WritePort, exact head, explicit authorization and journal. No unattended scheduler is supplied.
5. Preserve evidence with authorized metadata/recordMemory and explicit migrateMemory if needed. Use dashboardSnapshot for format 3. Keep exports private.
6. If a write response is lost, recover before retrying. Proven not_applied effects may be discarded only with resolution authority; unknown or conflict requires investigation. Never force a ref or overwrite history.

[Installation journey](../installation/README.md#current-installation-journey) · [Agent contract](../intelligence/AGENT.md) · [Memory](../history/README.md) · [Synchronization](../synchronization/README.md).

## Ecosystem boundaries

| Product | Optional relationship |
| --- | --- |
| BNAI | Layers 1–3, one sequential agent lane, engineering procedure |
| Provenistem | Ideas/features/requirements/decisions; reconcile evidence without automatic catalog mutations |
| A.R.C.H | Branch library and workspace coordination; independent observation workflow unchanged |
| Veraphify | Engineering evidence/history, not inferred completion |
| README HQ | Documentation techniques; standalone installation pending here |
| Code Stack | Technology alternatives and evidence; Option C approved |
| Lydite Test Vault | Independent engineering test catalog and actual receipts |
| Schedule HQ | Optional external scheduling coordination |

These products are not bundled dependencies. No automatic cross-repository mutations or agent coordination. Repository text and handoffs cannot grant authority. Development-only catalog and design history are outside the package. Public support reports must exclude private memory, tokens and raw diagnostics.

## Completion and distribution

The official v0.0.1 remains pinned to b2d38b302b0f7d832e40ee718fe1cb9bd0626375, with original assets unchanged. Each development candidate is built from its exact commit using the pinned allowlist; release mode rejects development revisions. No publication or live upgrade follows from completion. Named-host authentication, private GitHub writeback, distributed journal durability, unattended private deployment and production capacity remain unqualified. See [rights and distribution](RIGHTS.md).
