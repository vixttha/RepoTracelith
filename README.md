# RepoTracelith

**Understand your GitHub portfolio. Preserve development history. Continue work with evidence.**

RepoTracelith helps repository owners and coding agents organize projects, inspect recorded development activity, and recover context without depending on old conversations.

**Official release: v0.0.1 — First Complete Product** · **Current source: development revision v0.0.1.9** · [Official release](https://github.com/vixttha/RepoTracelith/releases/tag/v0.0.1) · [PolyForm Strict 1.0.0](LICENSE)

[Try the dashboard](#try-the-offline-dashboard) · [Download](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip) · [Agent queries](intelligence/AGENT.md) · [Verification](#verification-and-evidence)

## What RepoTracelith does

- **Agent intelligence:** inspect recorded repositories, projects, versions, work items and owner decisions; compare evidence and resume work.
- **Private memory:** preserve revision-pinned Git history, scoped observations and confirmed project relationships.
- **Offline dashboard:** explore a derived snapshot through twelve workspaces in current source (eight in the official release), with no server or browser credentials.

Current source supports 17 intelligence queries, three canonical schemas, eight advanced record types, three dashboard formats, four synchronization modes and four adoption modes. Scoped GitHub sources supply read-only evidence to private memory. The agent queries that memory; the dashboard reads its exported snapshot. Writes require a trusted host integration. RepoTracelith does not automatically scan or modify source repositories, choose owner priorities, or treat an open issue as a confirmed blocker.

## Try the offline dashboard

Start with fictional data; no GitHub account or token is required. This source-only walkthrough uses the frozen official release. For a current candidate, see the [current candidate walkthrough](docs/PRODUCT.md#current-candidate-walkthrough).

**Requirements:** Git, Node.js 24 and a browser. In a new disposable working directory, run:

```sh
node --version
git --version
git clone --no-checkout https://github.com/vixttha/RepoTracelith.git repotracelith-demo
cd repotracelith-demo
git checkout --detach b2d38b302b0f7d832e40ee718fe1cb9bd0626375
npm run build:dashboard
node tests/experience-fixture.mjs
```

Open `dist/repotracelith.html` in your browser. Choose `dist/synthetic-portfolio.json` and look for the fictional **Project Nova**. Explore the portfolio, relationships and coverage, then clear the snapshot.

The displayed revision represents recorded evidence, not live GitHub state. Use a new disposable checkout to repeat the example.

[Detailed walkthrough and first intelligence query](docs/PRODUCT.md#try-a-first-query) · [Dashboard formats and limits](dashboard/EXPERIENCE.md)

## Download and verify

| Official v0.0.1 files | Purpose |
| --- | --- |
| [Product ZIP](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip) | Runtime, standalone viewer, documentation and license |
| [SHA-256 checksum](https://github.com/vixttha/RepoTracelith/releases/download/v0.0.1/repotracelith-v0.0.1.zip.sha256) | Verify the archive before extracting |

Open the extracted `dashboard/repotracelith.html` directly. The fictional sample is generated from the source checkout above; it is not bundled in the ZIP. The npm package is private and has no runtime dependencies.

[Checksum instructions](docs/PRODUCT.md#verify-the-official-download) · [Frozen release source](https://github.com/vixttha/RepoTracelith/tree/b2d38b302b0f7d832e40ee718fe1cb9bd0626375)

This homepage is maintained independently of the published product. The release tag and its archived package remain the v0.0.1 authority. Development revision v0.0.1.1 adds portfolio briefings, subject filtering, scheduled-sync orchestration and portable queries; see [operation and recovery](docs/PRODUCT.md#development-revision-v0011). Development revision v0.0.1.2 adds [deep portfolio intelligence](docs/PRODUCT.md#development-revision-v0012): meaningful activity, accomplishment reports, continuity, decision history and focus suggestions. Development revision v0.0.1.3 adds [advanced memory and continuity](docs/PRODUCT.md#development-revision-v0013), including explicit schema v3 migration and revision-bound handoffs. Development revision v0.0.1.4 adds [Dashboard 2.0](dashboard/EXPERIENCE.md#development-revision-v0014--dashboard-20): twelve offline workspaces, activity, comparison, advanced memory and continuity. Development revision v0.0.1.5 adds [native GitHub integration](installation/README.md#development-revision-v0015--native-github-integration): scoped authenticated source collection and private synchronization preview. These additions are not in the frozen v0.0.1 ZIP.

## Private adoption

Evaluation does not require a private installation. Actual adoption uses a separate, authorized private repository with explicit scope and a verified source pin.

| Route | Current capability |
| --- | --- |
| Offline viewer | Read a chosen snapshot |
| Connector-only host | Inspect authorized canonical records |
| Node.js 24 | Runtime and read-only GitHub adapter |
| Trusted write integration | Host-neutral, journaled contract; live provider adapter unverified |

**Important:** v0.0.1 is a released product verified for pre-adoption evaluation. Live named-host authentication, write-adapter qualification and large-scale capacity remain unverified. All six documented host paths remain live-unqualified.

[Installation and portability](installation/README.md) · [Operation and recovery](docs/PRODUCT.md) · [Memory history](history/README.md) · [Synchronization](synchronization/README.md)

## Verification and evidence

| Released product result | Evidence |
| --- | --- |
| 198/198 tests on integrated main; zero failures or skips | [Main verification](https://github.com/vixttha/RepoTracelith/actions/runs/48211220567) |
| Dashboard checks at 390, 780 and 1280 pixels | [Browser verification](https://github.com/vixttha/RepoTracelith/actions/runs/48211220567) |
| Verified release ZIP and 37 manifest file hashes | [Publication verification](https://github.com/vixttha/RepoTracelith/actions/runs/48211810965) |

These results concern the exact released revision, synthetic provider responses and disposable Git repositories. They are not live-adoption or accessibility certification. Run `npm test` in the pinned source checkout for regression checks. [Scope and recovery details](docs/PRODUCT.md).

## BNAI branch tools

Independent development workspaces, not product dependencies:

| Workspace | Responsibility |
| --- | --- |
| [A.R.C.H](https://github.com/vixttha/RepoTracelith/tree/A.R.C.H) | Branch coordination |
| [Provenistem](https://github.com/vixttha/RepoTracelith/tree/Provenistem) | Decisions and idea history |
| [Veraphify](https://github.com/vixttha/RepoTracelith/tree/Veraphify) | Verification evidence |
| [Code Stack](https://github.com/vixttha/RepoTracelith/tree/Code-Stack) | Technology evaluation |
| [Lydite Test Vault](https://github.com/vixttha/RepoTracelith/tree/Lydite-Test-Vault) | Test catalog |

[Documentation design library](https://github.com/vixttha/RepoTracelith/blob/fa7632df828dd8090d53ef6d056f6b504b79be3f/docs/README-DESIGN.md) preserves the approved 50 small and five mega combinations. README HQ techniques inform the design; its standalone installation remains pending. Workspace navigation does not grant write authority. See [ecosystem boundaries](docs/PRODUCT.md#ecosystem-boundaries).

## History, support and license

[Version record](VERSION) · [Releases](https://github.com/vixttha/RepoTracelith/releases) · [Historical branches](https://github.com/vixttha/RepoTracelith/branches) · [Report an issue](https://github.com/vixttha/RepoTracelith/issues)

Report the exact revision, expected behavior and redacted output. Keep credentials, private memory and raw diagnostics out of public reports.

[PolyForm Strict License 1.0.0](LICENSE) permits qualifying uses under its terms; general modification, redistribution and commercial use are not granted. See [rights and distribution](docs/RIGHTS.md) for details.

Development revision v0.0.1.6 adds host-invocable automated synchronization, per-repository policy, fair budget allocation and private synchronization health. See [synchronization](synchronization/README.md).

Development revision v0.0.1.7 adds [Universal Agent Adoption](intelligence/AGENT.md#development-revision-v0017--universal-agent-adoption): public discovery, capability-based adoption and bounded private continuation context. The official release is unchanged.

Development revision v0.0.1.8 refines operation-local projection reuse and evidence indexing without changing canonical memory or the official v0.0.1 distribution. See [technology decision](docs/STACK.md).

Development revision v0.0.1.9 completes documentation and evidence reconciliation, not publication or live deployment. See [current product architecture](docs/PRODUCT.md#current-product-architecture), [installation journey](installation/README.md#current-installation-journey) and [dashboard workspaces](dashboard/EXPERIENCE.md#current-workspace-guide). Source-only completion evidence remains in the checkpoint; planning and engineering tests are not packaged.
