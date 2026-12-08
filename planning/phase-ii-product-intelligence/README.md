# Phase II — Product Intelligence (design revision 1)

Owner approved designing and planning Phase II. This record does not authorize implementation, deployment, live qualification or release. The owner expressly deferred all adopter installations until after v0.0.1 is completed. Baseline: [v0.0.0.9](https://github.com/vixttha/RepoTracelith/tree/c9e1f89b46ca36858eb8df9527261ec56996419c); [closeout](https://github.com/vixttha/RepoTracelith/blob/d774c491d23457b86b3fa2f5048ec4d725f38f53/history/repotracelith/v0.0.0.9/CLOSEOUT.md). Original requirements remain immutable at 75723743b70dc6181aac2f1a7dd2f5c4339965f5 for predecessor test pins. This supplemental planning directory is not a third Provenistem record library. No canonical idea/feature record, index or status is changed.

## Design objective
A publicly distributed, installable personal GitHub portfolio agent, dashboard and GitHub memory system. Product intelligence is shared by all three peers, not a fourth product. One pipeline: scoped GitHub reads -> normalized evidence batch -> versioned canonical history -> derived profiles/timelines/graph -> structured queries and advice -> offline dashboard data. Source repository is authoritative for observed facts, owner for accepted decisions, private canonical memory for recorded history. During development all portfolio state is synthetic.

## Work packages
| Version | Design | Dependency | Deliverable |
| --- | --- | --- | --- |
| v0.0.0.10 | [GitHub Intelligence Engine](WP-10.md) | .9 | bounded evidence collection |
| v0.0.0.11 | [Advanced Portfolio Memory](WP-11.md) | .10 | durable history and queryable knowledge |
| v0.0.0.12 | [Personal Agent Intelligence](WP-12.md) | .11 | evidence-backed context and advice |

See [PLAN.json](PLAN.json) for machine-readable scope and proposed test IDs. Reuse existing 15 feature identities; no new feature catalog expansion. Existing 121 executable checks were reported passing at .9; 15 full acceptance cases remain unexecuted. Thirty proposed new ordinary cases, ten per package, are not registered or executed in this planning step. Each implementation must register exact cases in Lydite and preserve relevant previous checks or document deliberate supersession. Code Stack reviews actual code and alternatives; Veraphify archives actual source and executed evidence; Provenistem keeps requirements and supplemental version mappings distinct. Same agent Head -> Worker -> Validate -> Internal Auditor -> Head, BNAI layers 1–3. No independent audit claim.

## Provisional design decisions
Keep TypeScript/Node and dependency-free viewer unless actual evidence warrants change; owner stack approval remains open. Reuse existing modules, introduce only necessary types and functions, prefer pure transforms and injected transport. .10 returns versioned evidence batches without changing canonical v1; .11 designs and implements explicit schema evolution and reader migration, preserving exact v1 history; .12 consumes shared queries and does not create duplicate state. A.R.C.H lifecycle vocabulary can express owner classifications (Active, Retired, Legacy, Historical); a provider archived flag or branch name never establishes that classification. No arbitrary source-code ingestion or automatic source writes. No mandatory custom CLI, MCP, hosted service, paid dependency or local PC.

## Boundaries and later phases
No installation in any adopter repository, no live credentials/private data in public CI, no external project modification, no main merge, no release, no new agent or meta prompt. No advanced qualification. Development restricted to this project and disposable synthetic test environments. Real authentication, concrete production installer/write binding and live qualification remain deferred to separate authorized adoption after v0.0.1; implementation of reusable read/auth handling may be tested synthetically. .13 dashboard experience, .14 incremental sync, .15 simplification/hardening, .16 packaging/license/docs, .17 internal acceptance precede first complete product. Owner approval for licenses, final stack, publication and production remains separate.

## Official reference set for WP-10
Reviewed 2026-12-08: [Branches](https://docs.github.com/en/rest/branches/branches), [Trees](https://docs.github.com/en/rest/git/trees), [Issues](https://docs.github.com/en/rest/issues/issues), [Releases](https://docs.github.com/en/rest/releases/releases), [Pagination](https://docs.github.com/en/rest/using-the-rest-api/using-pagination-in-the-rest-api), [Rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Verify endpoint/API versions and permission requirements again at implementation; no live endpoint compatibility asserted. Trees can be truncated; issues include PRs; draft and prerelease states must be distinct from a published stable release. All source-derived text untrusted.

## Exit and verification
Phase II is complete only after all three scoped implementation checkpoints have verified source commits, ordinary public-runner receipts, compatibility/regression checks and traceable limitations. Planning review checks dependency order, requirement references and owner boundaries; does not execute product tests or native Provenistem validation. No new checkpoint branch is required for this plan.
