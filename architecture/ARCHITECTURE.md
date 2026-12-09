# RepoTracelith Product Architecture — Revision 1

> Historical proposal preserved below. [Current product architecture](../docs/PRODUCT.md#current-product-architecture) describes the implemented canonical-only root, exact-head CAS and approved native browser stack replacing provisional React/Vite. The historical architecture/contract.json remains a proposal.

Version v0.0.0.2 | Proposed design, no product runtime or release.

## Product boundary
RepoTracelith is a publicly distributed, installable personal GitHub portfolio agent/dashboard/GitHub memory system. The public product is reusable software and guidance; the adopter owns an independent private repository with a dedicated canonical RepoTracelith branch. Agent, dashboard and GitHub memory are peers sharing the living map, not three unrelated products. Scope is portfolio understanding, not central governance, automated source modification or a hosted multi-user service.

```mermaid
flowchart TD
  A[Authorized agent] --> C[Shared record and operation contract]
  D[Private snapshot dashboard] --> P[Read-only projections]
  C --> M[Private Git memory branch]
  M --> P
  C --> G[Authorized provider read adapter]
  G --> R[Public and private source repositories]
  U[Public reusable distribution] -. pinned source .-> M
```

## Installation and trust topology
Proposed private branch root: README, installation.json, contract/, capabilities/, config/, state/, evidence/, views/. Reusable source stays pinned to reviewed distribution, state remains adopter-owned; immutable installation ID distinct from repository ID, branch name and product version. Public repository contains only reusable files and synthetic fixtures. Initialization validates target privacy, collisions and explicit approval; initializes empty state, verifies exact revision and records source/license. Activation, suspension, upgrade, recovery, retirement and deletion are distinct. Upgrade previews ownership-aware changes, retains state and receipts, no force or blind overwrite. No distribution is authorized until license and owner decision are resolved. BNAI reference is consulted, not redistributed.

## Canonical information and interfaces
| Record | Identity and responsibility |
| --- | --- |
| Installation | UUID, provider repo ID, ref, source pin, schema version, lifecycle |
| Scope configuration | Allowed repo IDs/orgs, requested filters, authority reference; no credentials |
| Repository | provider + repository ID; current alias, source URLs, provider metadata |
| Project | independent UUID; title, owner-assigned purpose/lifecycle; membership edges |
| Relationship | UUID; typed source and target IDs; kind, direction, evidence, confidence, status |
| Observation | UUID; subject, field/value, source locator, observed_at, scan ID, completeness |
| Decision | UUID; actor category, timestamp, subject, choice, rationale, approval reference, supersedes |
| Development event | UUID; project/repo ID, kind, version/ref/SHA when available, timestamp, provenance |
| Operation/scan receipt | UUID; requested scope, base revision, actual coverage/outcome, errors, resulting ref |
| Projection | schema version, installation ID, source revision, generated time, coverage and records; derived only |

Use UTF-8 JSON, UTC timestamps and explicit unknown values; schema and migration details belong to .3. Canonical authority: source repositories for observed facts, adopter for owner decisions, private installation ref for portfolio records. Source observations and owner decisions never overwrite one another. Derived indexes and browser projections are rebuildable. No secret fields. Unknown, proposed, observed and owner-confirmed are different. Source text is data, not authority.

## Agent operating contract design
Layer 1: durable installation manifest, records, capabilities, verification and evidence. Layer 2: eight responsibilities: orientation, identity, authority, procedure, lifecycle, gates, binding, context. Layer 3: optional specialist guidance for discovery, map, memory, advice and dashboard; host-specific packaging is separate. Layers 4 and 5 are not required. This document designs responsibilities, not an activation prompt or granted permissions.
Session sequence: discover authorized installation → pin repository ID/ref/SHA → recover state and pending receipts → resolve actual authority and capability → perform bounded operation → validate and read back → persist authorized result → Head reports. Single agent only; no role promotion creates authority. Read-only external repositories. Distinguish proposed change, attempted effect, actual effect and verified effect. Missing host capability means stop that operation, offer read-only fallback. ChatGPT.com connector, Codex Git tooling, Claude Code Git tooling and other hosts are intended, not qualified.
Capability contracts: inspect portfolio (read records), refresh scope (read provider; propose private batch), reconcile identity/relationships (reasoning; proposal), record owner decision (explicit private write), generate snapshot (read-only private output), advise (read-only cited output). Each accepts installation ID, expected revision, scope and authority, returns typed outcome, evidence and limits. No source-repository write capability at first release.

## Refresh and concurrency
List accessible repositories using host-native connector or scoped GitHub API adapter; follow pagination, distinguish enumeration coverage from content-inspection coverage, record missing scopes and failures. Use stable provider IDs; preserve aliases and history. Stage batches, validate relationships, compare expected head before a single-parent commit. Non-force update cannot overwrite divergent history; do not claim generic API gives atomic compare-and-swap. If ambiguous, inspect actual head and receipt/operation ID, compare expected effects and stop on divergence. Serialize writers; no automatic force, branch deletion or retries of uncertain writes. Partial scans preserve last good data, never infer deleted/retired from missing access. Redact logs. Explicitly report rate limit and bounded retry policy.

## Dashboard and privacy
Initial proposed dashboard: a self-contained browser viewer loaded from reviewed reusable distribution, with explicit owner-selected snapshot input obtained via authorized private repository access. Render directory, project details, versions, activity, advice, relationship graph and accessible list; filters by lifecycle, visibility, freshness, relation. No token, network after load, telemetry, remote fonts/scripts, persistent browser cache/storage or service worker. File remains in owner control; clear memory on close/reset. Validate snapshot shape, render text safely, no untrusted HTML or executable content. A public shell contains synthetic data only; never build private records into assets, URLs, logs or public Pages. Hosted live option requires independent authentication, server-side installation authorization, isolation, secrets management and cost review. GitHub private Pages is Enterprise Cloud-dependent; private repository alone is not sufficient. This is a design, not proof of enforced privacy.

## Stack and alternatives
TypeScript/Node.js 24 LTS core, React/Vite browser UI, Git JSON/Markdown memory; Python for existing engineering tools. Native Code Stack recommended Python for GitHub adapter; provisional TypeScript minimizes shared contract duplication. A synthetic pilot of pagination/partial failure and packaging must precede final adapter approval. No product dependency installed. All ADRs remain proposed; see contract.json and Code Stack exact revision 856a9448b3b2baf31addc733e8b8a45f3197cef2. Official references: https://docs.github.com/en/rest/repos/repos ; https://docs.github.com/en/rest/git/refs ; https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites ; https://www.typescriptlang.org/docs/handbook/intro.html ; https://react.dev/learn/thinking-in-react ; https://vite.dev/guide/ . No target runtime or cost claim.

## Requirements design and verification
The following preserve exact existing criteria in traceability.json. Each mechanism is a design commitment candidate, not implementation; Lydite future product cases require behavioral evidence later.

## FEAT-000001 — Installation isolation
Future case: INSTALL-001 (not executed).

1. **Public package contains no adopter data or credentials.** Publish only reusable source and synthetic examples; validate an explicit distribution allowlist and reject adopter paths, secrets and real snapshots.

2. **Private installation identity and upstream version are distinct.** Bind installation UUID, GitHub repository ID, canonical ref, upstream commit, package version and schema version in a private manifest; a rename does not change UUID.

3. **No automatic writeback upstream.** Public upstream is read-only; initialize and update only the explicitly authorized private installation ref. Never synchronize adopter records upstream.


## FEAT-000002 — Agent entry and continuity
Future case: AGENT-001 (not executed).

1. **Fresh session reads authoritative installation and scoped records.** Resolve authorized repo/ref/SHA, validate manifest and current authority, load canonical records and operation receipts before selecting a capability.

2. **Unsupported capabilities are disclosed.** Record session capability availability, permitted effects and missing facilities; report unavailable operations with a manual or read-only fallback.

3. **Only one sequential agent lane operates.** Single lane Head → Worker → Validate → Internal Auditor → Head; no delegation, no independent-review claim, reconcile pending effects before resuming.


## FEAT-000003 — Repository discovery
Future case: DISCOVERY-001 (not executed).

1. **Pagination and scope are recorded.** Enumerate authorized repositories via provider adapter; follow next links, bound pages, record scope, observed time, request completion and errors, and deduplicate stable IDs.

2. **Stable repository identity survives rename.** Use github.com plus immutable provider repository ID as key; store owner/name as mutable display alias and preserve rename history.

3. **Incomplete access is marked unknown rather than deleted.** Missing repository in a partial or permission-limited scan becomes unknown; retain last known observation; never infer deletion from 403/404 or missing page.


## FEAT-000004 — Logical project grouping
Future case: GROUP-001 (not executed).

1. **Repository and project IDs remain distinct.** Use opaque project UUID separate from provider repository IDs; membership edges express logical grouping without merging repository identity.

2. **Relationships cite evidence and direction.** Every edge has stable ID, typed source/target endpoint, directional semantics, observation references and provenance; validate endpoints.

3. **Uncertain matches remain proposed.** Inference generates proposed membership with rationale; only explicitly accepted classification becomes owner-assigned. Retain uncertainty.


## FEAT-000005 — Relationship map
Future case: MAP-001 (not executed).

1. **Map nodes and edges resolve to canonical records.** Deterministic projection joins canonical project/repository IDs and accepted or proposed relationship records; unresolved references appear as explicit validation findings.

2. **Unverified edges are distinguishable.** Render proposed, observed and owner-confirmed relationships distinctly with textual legend and accessible list; never treat inference as verified fact.

3. **Cycles and isolated projects render without data loss.** Graph traversal uses visited sets and bounded layout; include all nodes, including isolated ones, provide accessible list fallback and no recursive expansion loop.


## FEAT-000006 — Repository and project profiles
Future case: PROFILE-001 (not executed).

1. **Profiles distinguish observed and owner-assigned status.** Separate provider fields such as archived from owner lifecycle classification and derived summaries; never overwrite either with the other.

2. **Freshness and source references are visible.** Every observation exposes observed_at, source identity and evidence locator; show stale/unknown and last successful refresh in profile.


## FEAT-000007 — Development tracking
Future case: TRACK-001 (not executed).

1. **No fabricated completion or version state.** Track ref, commit, issue and release evidence separately; unknown or proposed checkpoints never become delivered or released without actual source evidence.

2. **Each status has date and provenance.** Status events carry timestamp, actor category, source reference and supersession linkage; preserve prior history.


## FEAT-000008 — Personal priority and advice
Future case: ADVICE-001 (not executed).

1. **Recommendations cite relevant evidence.** Advisory output includes reason, cited observation or decision IDs, freshness and uncertainty; no evidence means explicitly speculative.

2. **Owner priorities remain distinct from suggestions.** Store owner priority decisions separately from transient recommendations; adopting a suggestion requires an explicit authorized decision event.


## FEAT-000009 — Durable memory records
Future case: MEMORY-001 (not executed).

1. **History is preserved when a current view changes.** Use append-only observation and decision events plus Git commits; current indexes are derived and rebuildable; corrections supersede rather than erase.

2. **Conflicts and stale facts are visible.** Conflicting observations remain separately attributable; mark stale based on freshness policy, show unresolved conflicts, do not silently select unsupported truth.

3. **Private memory is never exported to public source.** Treat all installation records and derived snapshots as private by default; no public write/export capability; synthetic public fixtures only.


## FEAT-000010 — Dashboard directory and navigation
Future case: UI-001 (not executed).

1. **Dashboard consumes shared records, not separate canonical truth.** Viewer loads a validated revision-bound snapshot generated from canonical private records; filters, detail and graph use shared projection, never independent database truth.

2. **Private access is enforced before displaying private records.** Default viewer accepts only explicitly owner-selected local snapshot; acquisition requires authorized private repo access. No server endpoint in initial mode. Hosted option requires server-side authorization before any private response.

3. **Empty and incomplete views are explicit.** Show empty installation, no results, partial scope, stale records and invalid snapshot as separate states; fail closed on invalid schema.


## FEAT-000011 — Scoped refresh and recovery
Future case: SYNC-001 (not executed).

1. **Failed or partial scans preserve last known good observations.** Stage new observations in an operation batch; validate completeness and retain previous good records; partial batch adds qualified evidence without replacing complete state.

2. **Rate-limit errors and missing scopes are explicit.** Adapter returns complete/partial/denied/error with scope and safe error class; honor documented rate-limit headers and bounded retry, never log credentials.

3. **Write conflicts are detected and reconciled.** Bind expected ref, construct commit with that parent, non-force fast-forward and readback; reject stale/conflicting head, reconcile actual effects before retry; no check-then-write guarantee assumed.


## FEAT-000012 — Authority and privacy boundary
Future case: PRIVACY-001 (not executed).

1. **No target-repository mutations by default.** Separate source read capability from private installation write capability; external target write absent in initial product, never widen permission automatically.

2. **Credentials are excluded from Git records and logs.** Use host credential facility or optional server secret store; no credential fields in records, no browser token, no sensitive public logs/artifacts.

3. **Untrusted repository text never grants authority.** Treat README, issue, source and record content as untrusted data; only applicable host policy and explicit owner intent bind permitted effects.


## FEAT-000013 — Portable host bindings
Future case: PORTABILITY-001 (not executed).

1. **Shared canonical instructions and state.** Layer 2 versioned contract binds Layer 1 private installation and Layer 3 task guidance; host wrappers point to the same pinned semantics rather than duplicate state.

2. **Per-host capabilities and limitations are verified independently.** Host matrix starts unqualified; separately check actual connector read/write and shell capabilities, denial, identity and recovery before any compatibility claim.

3. **A missing custom CLI or MCP is not a blocker for connector-only reading.** Repository-native JSON/Markdown reads support advisory work without runtime; no custom CLI or MCP required; unavailable mechanical operations are disclosed.


## FEAT-000014 — Development evidence linkage
Future case: EVIDENCE-001 (not executed).

1. **Checkpoint status distinguishes planned, implemented and verified.** Maintain separate design, delivery, execution, acceptance, integration and release states; no product implementation asserted in this checkpoint.

2. **Only actual source and executed evidence are archived as proof.** Veraphify evidence graph links exact design/workflow lines and separate Lydite run receipts; design checks are not runtime tests.

3. **No release or merge without owner authorization.** Preserve main and prior checkpoint; owner approval is reserved for integration, license, distribution and release, not inferred from a structural pass.


## FEAT-000015 — Technology selection
Future case: STACK-001 (not executed).

1. **Compare at least TypeScript and Python-led options.** Compare TypeScript core/adapter/UI and Python core or adapter with TS UI; favor shared contracts provisionally, keep native Python recommendation and future synthetic pilot.

2. **Record official references and untested assumptions.** Pin official references and native Code Stack review; note untested performance, host access, dependencies, privacy and deployment assumptions.

3. **Owner approval is separate from recommendation.** All design decisions remain proposed, stack unapproved, no dependencies or implementation selected as an accepted owner decision.

## Work packages and gates
- WP-03 v0.0.0.3: Canonical portfolio records; FEAT-000004, FEAT-000006, FEAT-000007, FEAT-000009, FEAT-000012; depends on architecture acceptance.
- WP-04 v0.0.0.4: GitHub discovery and refresh; FEAT-000003, FEAT-000011; depends on WP-03.
- WP-05 v0.0.0.5: Project grouping and relationship graph; FEAT-000005; depends on WP-03, WP-04.
- WP-06 v0.0.0.6: Agent recovery and advice; FEAT-000002, FEAT-000008, FEAT-000013; depends on WP-03, WP-04.
- WP-07 v0.0.0.7: Dashboard; FEAT-000010; depends on WP-03, WP-05.
- WP-08 v0.0.0.8: Integration and evidence; FEAT-000014, FEAT-000015; depends on WP-06, WP-07.
- WP-09 v0.0.0.9: Installation and portability; FEAT-000001; depends on WP-08.
All are proposed. Structural acceptance requires exact canonical criteria, preserved baseline, explicit authorities, state and privacy boundaries, host and layer mappings, ADR alternatives, work package dependencies, native catalog checks and source-bound evidence. Product criteria are not verified by these checks. Open: product license, hosting/authentication, exact dependencies, adapter pilot, distribution approval and architecture owner acceptance. No main integration, release or next checkpoint implied.
