# Phase III — Product Experience / design revision 1

Requested design and plan only. Baseline [v0.0.0.12](https://github.com/vixttha/RepoTracelith/tree/fadfff3f27271dfc45a5bfa1ddb723c0f8884523) and [Phase II closeout](https://github.com/vixttha/RepoTracelith/blob/da884f06bcfd4649be9a2ba6e0e2efe2e41b8e0d/planning/phase-ii-product-intelligence/CLOSEOUT.md), 151 executable checks passed, 167 registered cases and 15 full acceptance cases unexecuted. The owner has expressly deferred adopter installations until after v0.0.1. This plan neither authorizes implementation nor asserts release or live qualification.

## Product objective
One publicly distributable personal GitHub portfolio agent, dashboard and GitHub memory system. Make richer Phase II knowledge visible and keep it current. Close the existing v1/v2 integration gap. Do not introduce a separate database, additional agent, hosted service or new feature identities. Product intelligence, presentation and persistence share the same source revision; facts, owner decisions and suggestions remain distinct.

| Checkpoint | Design | Handoff |
| --- | --- | --- |
| v0.0.0.13 | [Dashboard Design & Functionality](WP-13.md) | Rich private projection and usable offline interface |
| v0.0.0.14 | [Portfolio Synchronization Engine](WP-14.md) | Revision-bound v2 continuity across scans and sessions |

## Audit and decisions
Actual .12 modules reviewed: tools/build-dashboard.mjs, dashboard/viewer.html and viewer.js, src/dashboard/model.ts, src/memory/history.ts, src/agent/intelligence.ts, src/intelligence/collector.ts, src/integration/core.ts, src/installation/github.ts. The .7 viewer bundles browser-compatible v1 modules; v2 history/collector uses Node crypto and Buffer. Do not simply strip imports or duplicate business logic in browser. Proposed .13 generates a minimized derived projection through the existing Node history and agent query functions, then validates and displays it offline; no raw v2 origin bytes or unnecessary canonical payload in the projection. .14 extends the existing host contract and canonical validation to v2, preserving v1 compatibility. No live adopter repo or installation. Current 8 MiB snapshot/history and 1 MiB GitHub Contents read bounds remain until measured redesign; fail visibly rather than truncate canonical history. Dependency-free implementation and TypeScript/Node remain provisional, not final owner stack approval.

## Verification and boundaries
PLAN.json specifies 24 proposed ordinary cases (12 per version). No tests registered or executed in this planning step. Preserve existing 151 checks or document explicit supersession, register new tests in Lydite, run native Code Stack and Veraphify on exact candidates, preserve receipts and original requirements. Same agent Head -> Worker -> Validate -> Internal Auditor -> Head, BNAI layers 1–3 only, no independent audit claim. Standard free GitHub public runners and synthetic data/disposable Git repositories only; no real credentials, public adopter data, external repo changes, meta prompts, advanced qualification, main merge or release. User selects a private snapshot; this is not browser authentication.

Phase IV follows with .15 simplification and hardening, .16 licensing and packaging, .17 full pre-adoption acceptance. Concrete production GitHub writes, actual adopter installation and live operational qualification remain deferred until after .1 and separate authorization. Reconcile installer product version and distributable files during .16; .14 must establish a coherent synthetic v2 read/write contract first. Owner approval reserved for release, licenses and main integration.
