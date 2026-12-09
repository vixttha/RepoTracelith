# RepoTracelith

**Understand your GitHub portfolio, preserve development history, and pick up work with evidence instead of relying on old conversations.**

RepoTracelith is a personal portfolio intelligence and continuity system for repository owners and coding agents. It connects structured intelligence, private Git-backed memory, and an offline dashboard without requiring a particular AI provider or hosted dashboard service.

**Product: v0.0.1 — First Complete Product** · [Official release](https://github.com/vixttha/RepoTracelith/releases/tag/v0.0.1) · [PolyForm Strict 1.0.0](LICENSE)

[Try the offline dashboard](#try-the-offline-dashboard) · [Use the intelligence runtime](#try-a-first-query) · [Plan private adoption](#private-adoption) · [Verify the product](#verification-and-evidence) · [Explore development workspaces](#bnai-branch-tools)

## Choose your starting point

| I want to… | Start here |
| --- | --- |
| Understand my repositories and projects | [What the product does](#what-the-product-does) |
| See the dashboard without connecting GitHub | [Offline demonstration](#try-the-offline-dashboard) |
| Ask structured portfolio questions | [First query](#try-a-first-query) |
| Preserve my own portfolio history | [Installation guide](installation/README.md) |
| Understand what an agent can do | [Agent query contract](intelligence/AGENT.md) |
| Check a claim about the release | [Verification and evidence](#verification-and-evidence) |

## What the product does

| Capability | Practical result |
| --- | --- |
| Repository intelligence | Collect scoped repository, branch, version and work-item evidence |
| Private memory | Retain observations, owner decisions and development history in a revision-pinned Git record |
| Project relationships | Distinguish proposed links from owner-confirmed project membership |
| Personal agent | Query overview, project, development, work, compare, resume and advice |
| Synchronization | Plan bounded collection and preserve complete observations through partial scans |
| Offline dashboard | Explore an authorized snapshot without a server, browser credentials or network requests |

The product does not infer that an open issue is a blocker, choose priorities for the owner, automatically schedule scans, or write to tracked source repositories. It is not a hosted GitHub analytics service or a general source-code search engine.

## How the components fit together

```mermaid
flowchart LR
    S["Scoped GitHub sources"] -->|Read evidence| M["Private Git memory"]
    M -->|Pinned history| A["Agent intelligence"]
    M -->|Private derived snapshot| D["Offline dashboard"]
    A -->|Authorized host write port only| M
```

Source repositories are read-only. Memory retains the owner-approved scope and evidence. The agent reads that history and can request effects only through a trusted write port. The dashboard reads a derived snapshot; it never writes memory. The distribution itself contains reusable product files, not an adopter's private state.

## Try the offline dashboard

Start with the fictional portfolio, not your real repository credentials.

**Prerequisites:** Git and Node.js 24, plus a browser. Use a disposable directory named `repotracelith-demo` that does not already exist. These commands use Node and Git directly and do not install npm dependencies.

```sh
node --version
git --version
git clone --no-checkout https://github.com/vixttha/RepoTracelith.git repotracelith-demo
cd repotracelith-demo
git checkout --detach b2d38b302b0f7d832e40ee718fe1cb9bd0626375
npm run build:dashboard
node tests/experience-fixture.mjs
```

The pinned release checkout creates two files:

| File | Purpose |
| --- | --- |
| `dist/repotracelith.html` | Standalone dashboard |
| `dist/synthetic-portfolio.json` | Fictional, private-classified example snapshot |

Open the HTML file in a browser, choose the JSON file and inspect Overview, Projects, Repositories, Development, Timeline, Relationships, Priorities & advice, and Memory & coverage. You should see the fictional Project Nova and a snapshot revision, not live GitHub state. Explore the relationship list for the text equivalent of the diagram and clear the snapshot when finished.

The demo does not require a GitHub account or token. Network access is needed for the initial clone only. The output commands refuse to overwrite existing files; use a new disposable checkout if repeating the demo. Delete only that disposable directory when finished.

**Already downloaded the official ZIP?** Open its `dashboard/repotracelith.html` directly. The demo JSON is not included in the release ZIP; generate it using the separate source checkout above.

[Dashboard format and limits](dashboard/EXPERIENCE.md) · [Fictional demo source](https://github.com/vixttha/RepoTracelith/blob/b2d38b302b0f7d832e40ee718fe1cb9bd0626375/tests/experience-fixture.mjs)

## Try a first query

From the extracted official package or the pinned source root, create a file named `demo.mjs` with this fictional example. It creates in-memory schema v2 data and performs a read-only overview query; it does not create a repository or write to GitHub.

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

Expected output: `1` (one scoped repository, not a completed scan). Next, read the [agent query contract](intelligence/AGENT.md) for evidence, freshness and uncertainty semantics. The example is intentionally synthetic.

## Download and verify

Use the [official v0.0.1 release ZIP](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip) and its [SHA-256 file](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip.sha256). The release ZIP includes the viewer, runtime, documentation, license and package manifest. It excludes tests, engineering workflows and adopter state. The npm package is private; do not use npm install as a distribution channel.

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

## Private adoption

RepoTracelith can be evaluated without installing private memory. Actual adoption needs an authorized private GitHub repository distinct from the public product, a stable repository ID, installation UUID, explicit scope, and a verified source pin. The installer is host-neutral and does not provision repositories or change visibility.

| Host route | What is available now | Boundary |
| --- | --- | --- |
| Offline viewer | Read a selected snapshot | No GitHub access or persistence |
| Connector-only host | Read and explain authorized canonical records | No mechanical runtime or write claim |
| Node.js 24 with GET-only GitHub adapter | Revision-pinned canonical reads | No provider write port |
| Trusted host integration | Journaled write contract and disposable-Git tests | Actual GitHub write adapter and named-host qualification remain unverified |

Use [installation and portability](installation/README.md), [operation and recovery](docs/PRODUCT.md), and [synchronization](synchronization/README.md) for the actual contracts. ChatGPT.com, Codex and Claude Code are not independently live-qualified.

For a fresh installation choose schema v2 explicitly. V1 compatibility and migration preserve original bytes and history. The canonical state belongs in `state/memory.json` on the dedicated private `RepoTracelith` branch. The private journal, when supplied, must be on a trusted persistent volume. Do not publish state, tokens or private diagnostic output. If a write response is ambiguous, recover and inspect exact readback rather than retrying blindly.

| Data format | Read / use |
| --- | --- |
| Canonical v1 | Legacy memory and explicit migration input |
| Canonical v2 | Rich history, queries and synchronization |
| Derived dashboard formats 1 and 2 | Offline viewing only; never canonical input |

The REST Contents read limit is 1 MiB, and canonical history and rich snapshots are capped at 8 MiB. Actual capacity depends on evidence volume. See [history and memory](history/README.md) for compatibility and [operation and recovery](docs/PRODUCT.md#recover-rather-than-retry) for recovery.

## Verification and evidence

The v0.0.1 release was built from the exact integrated main commit, not a pre-adoption candidate. The same 198-test suite passed on the development candidate, merge preview and integrated main (594 executions, not 594 distinct tests).

| Claim | Evidence |
| --- | --- |
| 198/198 tests passed on integrated main; zero failed or skipped | [Main verification](https://github.com/vixttha/RepoTracelith/actions/runs/48211220567) |
| Merge preview tested and existing main workflow preserved | [Merge verification](https://github.com/vixttha/RepoTracelith/actions/runs/48194742508) · [PR #4](https://github.com/vixttha/RepoTracelith/pull/4) |
| Chromium viewer smoke at 390, 780 and 1280 pixels | [Main verification](https://github.com/vixttha/RepoTracelith/actions/runs/48211220567) |
| Released ZIP verified, including 37 manifest file hashes | [Publication verification](https://github.com/vixttha/RepoTracelith/actions/runs/48211810965) |

For source development, run `npm test` from the pinned checkout above. The offline demonstration is a small first action, not a replacement for the regression suite. Provider tests use synthetic responses and disposable Git repositories; privacy tests cover known credential patterns and fixtures, not all possible secrets. Full-scale capacity, live provider writes, named-host authentication and accessibility certification remain unverified.

## BNAI branch tools

These independent development workspaces are not runtime dependencies and do not grant write authority. The same coding agent uses their records as appropriate. Product, documentation and tool versions are independent.

| Workspace | Responsibility |
| --- | --- |
| [A.R.C.H](https://github.com/vixttha/RepoTracelith/tree/A.R.C.H) | Branch library and workspace coordination |
| [Provenistem](https://github.com/vixttha/RepoTracelith/tree/Provenistem) | Product decisions and idea history |
| [Veraphify](https://github.com/vixttha/RepoTracelith/tree/Veraphify) | Revision-specific verification evidence |
| [Code Stack](https://github.com/vixttha/RepoTracelith/tree/Code-Stack) | Technology evaluation |
| [Lydite Test Vault](https://github.com/vixttha/RepoTracelith/tree/Lydite-Test-Vault) | Test catalog and evidence |

README HQ technique selection is used as design guidance; standalone README HQ installation remains pending. See the [documentation design library](https://github.com/vixttha/RepoTracelith/blob/docs/readme-v0.0.1/docs/README-DESIGN.md) for the approved combination plan. This link points to a documentation draft branch, not the published homepage.

## Version history and support

[Product version](VERSION) · [Official release history](https://github.com/vixttha/RepoTracelith/releases) · [Historical checkpoints](https://github.com/vixttha/RepoTracelith/branches) · [Open issues and future work](https://github.com/vixttha/RepoTracelith/issues)

For a missing snapshot or unexpected result, check the source revision, selected format and reported coverage before assuming data was deleted. For bugs, report the exact revision, expected behavior and redacted output via [GitHub Issues](https://github.com/vixttha/RepoTracelith/issues). Keep private memory, credentials and raw diagnostics out of public reports. A missing capability or unverified host is not a delivered feature.

## Licensing

[PolyForm Strict License 1.0.0](LICENSE) governs RepoTracelith. It permits the qualifying uses specified in its terms; general modification, redistribution and commercial use are not granted. Additional rights require a separate grant, subject to applicable law. See [rights and distribution](docs/RIGHTS.md). Companion tools retain their own terms.
