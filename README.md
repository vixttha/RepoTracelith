# RepoTracelith

**Your GitHub portfolio, understood and remembered.**

A personal GitHub portfolio intelligence system for repository owners and coding agents. Organize related repositories into projects, explore recorded development activity, and resume work with evidence instead of reconstructing old conversations.

**Official release: v0.0.1 — First Complete Product** · **Current source: development revision v0.0.1.10**

[Explore the product](#how-it-works) · [Try it](#try-the-offline-dashboard) · [Adopt](#private-adoption) · [Verify](#verification-and-evidence) · [Maintain](#history-support-and-license)

## Choose your starting point

| I want to… | Start here |
| --- | --- |
| Understand my portfolio | [How it works](#how-it-works) |
| See a working example without credentials | [Try the offline dashboard](#try-the-offline-dashboard) |
| Evaluate the latest source | [Current candidate walkthrough](docs/PRODUCT.md#current-candidate-walkthrough) |
| Download the official product | [Download and verify](#download-and-verify) |
| Prepare a private installation | [Installation journey](installation/README.md#current-installation-journey) |
| Connect an agent or resume an assignment | [Agent adoption](intelligence/AGENT.md#current-adoption-journey) |
| Inspect evidence or recover an interrupted write | [Operation and recovery](docs/PRODUCT.md#recover-rather-than-retry) |

## How it works

Three components share one portfolio map.

| Personal agent | Offline dashboard | Private Git memory |
| --- | --- | --- |
| Understand projects, compare evidence, suggest next actions and recover context | Browse projects, repositories, activity, relationships and history | Retain canonical observations, decisions, work, checkpoints and handoffs |

Authorized GitHub sources supply scoped read-only evidence. The agent interprets the canonical memory; the dashboard displays private derived snapshots. A trusted host handles authorized persistence. Unknown or partial evidence never silently deletes earlier knowledge.

### Current source capabilities

| Area | Implemented scope |
| --- | --- |
| Portfolio intelligence | 17 query kinds; repository and project profiles; typed relationships |
| Development continuity | Eight advanced memory record types; six context profiles; revision-bound handoffs |
| Dashboard | Twelve workspaces; three snapshot formats; offline browser |
| GitHub observation | Eight resource types; four host-invocable synchronization modes |
| Adoption | Four capability-based modes; six documented host paths |
| Engineering | Node.js 24, TypeScript, native HTML/CSS/JavaScript, Git JSON; zero mandatory package dependencies |

[Architecture](docs/PRODUCT.md#current-product-architecture) · [Dashboard guide](dashboard/EXPERIENCE.md#current-workspace-guide) · [Memory](history/README.md) · [Synchronization](synchronization/README.md)

RepoTracelith does not grant agents authority, automatically mutate source repositories, provide a hosted dashboard or deploy an unattended scheduler. Recorded suggestions are not owner decisions.

## Try the offline dashboard

Start with a safe fictional portfolio. No GitHub token or private installation is required. This example deliberately pins the original official release, whose viewer supports eight rich views.

**Requirements:** Git, Node.js 24 and a browser. In a disposable directory where repotracelith-demo does not exist:

```sh
node --version
git --version
git clone --no-checkout https://github.com/vixttha/RepoTracelith.git repotracelith-demo
cd repotracelith-demo
git checkout --detach b2d38b302b0f7d832e40ee718fe1cb9bd0626375
npm run build:dashboard
node tests/experience-fixture.mjs
```

Open `dist/repotracelith.html` and select `dist/synthetic-portfolio.json`.

**Your first result:** look for fictional Project Nova, inspect its relationships and coverage, then clear the viewer. Unknown coverage is expected, not a failed installation.

If either generated file is missing or the viewer rejects the snapshot, inspect the command output and verify Node 24 and the pinned commit. Do not treat a blank viewer as success. Repeat in a new disposable directory.

**Want the current twelve-workspace version instead?** Use the [current candidate walkthrough](docs/PRODUCT.md#current-candidate-walkthrough) in a verified development candidate or corresponding source checkout. Its expected output is:

```text
Candidate demo: 17 queries, 1 scoped repository, format 3, no write authority
```

The example produces candidate-demo.json for the offline viewer. It exercises synthetic memory, not live private GitHub access. [First intelligence query](docs/PRODUCT.md#try-a-first-query) · [Pinned current-source baseline checks](https://github.com/vixttha/RepoTracelith/actions/runs/48291544429)

## Download and verify

| Distribution | Meaning |
| --- | --- |
| [Official v0.0.1 ZIP](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip) | Original published runtime, viewer and guides |
| [Official SHA-256 file](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip.sha256) | Check archive integrity before extraction |
| [Current development source](https://github.com/vixttha/RepoTracelith/tree/main) | Later refinements; not a replacement official release |

Use the [checksum instructions](docs/PRODUCT.md#verify-the-official-download). The original ZIP is pinned to [b2d38b3](https://github.com/vixttha/RepoTracelith/tree/b2d38b302b0f7d832e40ee718fe1cb9bd0626375). Open dashboard/repotracelith.html from the extracted package; the fictional sample is generated separately by the source demo. The npm package is private, not a public npm installation route.

Current development candidates use their own exact source commits and manifests. Do not mix a snapshot, runtime or guide from different revisions without checking compatibility.

## Private adoption

Evaluation comes first. Real adoption requires a separate authorized private repository, verified installation identity, explicit stable-ID scope and source pin.

| Actual host capability | Supported route |
| --- | --- |
| Documentation only | Understand the product and prepare |
| Connector read | Inspect authorized canonical records |
| Node.js 24 runtime | Execute queries and bounded read-only collection |
| Trusted write integration | Use the existing exact-head journal and recovery contract |

No provider label grants write authority. All six named host paths remain live-unqualified. Live private GitHub writeback, unattended deployment and distributed journal durability remain unqualified.

[Installation and portability](installation/README.md) · [Agent contract](intelligence/AGENT.md) · [Daily operation](docs/PRODUCT.md#daily-operation-and-maintenance)

## Verification and evidence

| Witness | Exact scope |
| --- | --- |
| [Original release main](https://github.com/vixttha/RepoTracelith/actions/runs/48211220567) | 198/198 tests; released revision |
| [Original publication](https://github.com/vixttha/RepoTracelith/actions/runs/48211810965) | Release ZIP and 37 manifest hashes |
| [Completed .1.9 main](https://github.com/vixttha/RepoTracelith/actions/runs/48291544429) | 318/318 tests, 100 semantic comparisons, 24 engineering workloads, browser 390/780/1280, 42 manifest hashes |
| [Current source workflow](https://github.com/vixttha/RepoTracelith/actions/workflows/phase-iv.yml) | Inspect results for the exact revision being evaluated |

The released product is verified for pre-adoption evaluation. The .1.9 baseline also exercised authenticated public-product read-only collection, synthetic adoption and disposable Git writes. These are not private live adoption, universal host compatibility, accessibility or production capacity certifications. A planned check is not a passed check.

## BNAI branch tools

Independent development workspaces, not product dependencies.

| Workspace | Responsibility |
| --- | --- |
| [A.R.C.H](https://github.com/vixttha/RepoTracelith/tree/A.R.C.H) | Branch coordination |
| [Provenistem](https://github.com/vixttha/RepoTracelith/tree/Provenistem) | Ideas and decisions |
| [Veraphify](https://github.com/vixttha/RepoTracelith/tree/Veraphify) | Verification evidence |
| [Code Stack](https://github.com/vixttha/RepoTracelith/tree/Code-Stack) | Technology evaluation |
| [Lydite Test Vault](https://github.com/vixttha/RepoTracelith/tree/Lydite-Test-Vault) | Test catalog |
| [README HQ](https://github.com/vixttha/README-HQ/tree/31387b2f2d94b8eee121ed7366459d2494e40499) | Authoring guidance; standalone installation pending authorized release |

[Independent ecosystem boundaries](docs/PRODUCT.md#ecosystem-boundaries). This homepage uses original target documentation informed by the pinned README HQ source guide and [Technique Library v0.1.11](https://github.com/vixttha/README-HQ/tree/792c4647fe7746206acf68627e82adaff1af7013); no README HQ package bytes are bundled. The [historical 107-technique design](https://github.com/vixttha/RepoTracelith/blob/fa7632df828dd8090d53ef6d056f6b504b79be3f/docs/README-DESIGN.md) remains intact.

## History, support and license

The planned .1.1–.1.9 product generation is complete. The .1.10 revision refreshes this homepage, not product features. [Generation audit](https://github.com/vixttha/RepoTracelith/blob/88a00408e7bdde0b90c1ccd918a1ce28bf470439/planning/v0.0.1.9.md) · [Historical branches](https://github.com/vixttha/RepoTracelith/branches) · [Version record](VERSION) · [Report an issue](https://github.com/vixttha/RepoTracelith/issues)

For maintenance, record exact revision, expected behavior and redacted output. Keep credentials, private memory and raw diagnostics out of public reports.

[PolyForm Strict License 1.0.0](LICENSE) permits qualifying uses under its terms; general modification, redistribution and commercial use are not granted. See [rights and distribution](docs/RIGHTS.md). No new release or private installation is implied by this README.
