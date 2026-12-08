# Starter and RepoTracelith v0.0.0.1 cases

The five PLAN cases exercise the planning checkpoint only. Fifteen product cases are future acceptance tests, not implemented or executed. DOCS-001 is the original catalog validator case.

| Case | Area | Priority | Suggested implementation | Expected outcome |
|---|---|---|---|---|
| DOCS-001 | Catalog | P0 | Python standard library | The validator accepts a well-formed catalog and exits successfully. |
| PLAN-001 | Planning | P0 | unittest: test_version | Version is v0.0.0.1 and status is planning_candidate; release is not asserted. |
| PLAN-002 | Planning | P0 | unittest: test_product | Agent, dashboard and GitHub memory are all present as peer components. |
| PLAN-003 | Planning | P0 | unittest: test_authority | Main and observed repositories are read-only by default; private adopter state never publishes upstream. |
| PLAN-004 | Planning | P0 | unittest: test_traceability | All 15 proposed feature IDs resolve to Provenistem records and each has a mapped product test. |
| PLAN-005 | Planning | P0 | unittest: test_stack | Stack choice is proposed, not owner-approved; canonical storage is Git-backed. |
| INSTALL-001 | Installation | P0 | Future integration; FEAT-000001 | Two synthetic private installs remain independent; no credentials or records in public distribution. |
| AGENT-001 | Agent | P0 | Future integration; FEAT-000002 | Fresh session recovers canonical scope and one-lane contract without relying on chat memory. |
| DISCOVERY-001 | Discovery | P0 | Future mocked API; FEAT-000003 | Multi-page authorized enumeration deduplicates by stable ID and reports incomplete visibility. |
| GROUP-001 | Project grouping | P1 | Future unit; FEAT-000004 | Multiple repositories group under a logical project without merging identities. |
| MAP-001 | Relationships | P1 | Future unit and UI; FEAT-000005 | Typed edges resolve endpoints; isolated nodes and cycles are handled. |
| PROFILE-001 | Profiles | P1 | Future unit and UI; FEAT-000006 | Owner-assigned and observed statuses and freshness remain distinct. |
| TRACK-001 | Development | P1 | Future unit; FEAT-000007 | Version and blocker states show exact provenance; unknown is not marked complete. |
| ADVICE-001 | Advisory | P1 | Future fixture; FEAT-000008 | Recommendations cite evidence and never overwrite priorities. |
| MEMORY-001 | Memory | P0 | Future unit; FEAT-000009 | Supersession preserves history and conflicting observations; no public export. |
| UI-001 | Dashboard | P0 | Future browser test; FEAT-000010 | Search, filtering and empty state work; unauthenticated private data denied. |
| SYNC-001 | Synchronization | P0 | Future mocked API; FEAT-000011 | Partial refresh preserves last good state; stale update is rejected. |
| PRIVACY-001 | Privacy | P0 | Future negative test; FEAT-000012 | Secrets and private records are absent from public outputs; no unauthorized target mutation. |
| PORTABILITY-001 | Portability | P1 | Future per-host smoke; FEAT-000013 | Missing host capability is reported, not bypassed; same canonical state read across hosts. |
| EVIDENCE-001 | Evidence | P0 | Future integration; FEAT-000014 | Unexecuted tests and missing implementation never appear as verified or released. |
| STACK-001 | Technology | P1 | Future review; FEAT-000015 | Stack alternatives and official references are present; approval remains separate. |

## v0.0.0.2 architecture checks

Structural design checks only. All prior cases and their historical outcomes remain unchanged.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| ARCH-001 | Architecture baseline | P0 | unittest test_baseline | Architecture candidate binds exact predecessor, three components and non-release state. |
| ARCH-002 | Requirements traceability | P0 | unittest test_traceability | Every exact canonical criterion has one architecture mapping and an existing future product case. |
| ARCH-003 | State ownership | P0 | unittest test_authority | Canonical record ownership, observation and owner decision authority are distinct; projections are read-only. |
| ARCH-004 | Privacy and deployment | P0 | unittest test_privacy | Default dashboard is offline snapshot mode; public deployment cannot contain private inputs; observed repos read-only. |
| ARCH-005 | Host and capability design | P0 | unittest test_hosts | Layers 1–3 and eight operating-contract responsibilities mapped; hosts unqualified; CLI and MCP optional. |
| ARCH-006 | Decision discipline | P0 | unittest test_decisions | Design choices remain proposed, alternatives and unresolved decisions explicit; no approval or release asserted. |
| ARCH-007 | Recovery | P0 | unittest test_refresh | Incomplete scan retains prior observations; expected revision and readback specified; no blind retry. |
| ARCH-008 | Development sequencing | P1 | unittest test_work_packages | All 15 features allocated to future packages, dependencies acyclic and no implementation asserted. |

## v0.0.0.3 canonical memory tests

These exercise the pure memory module on synthetic input; no live GitHub, installation, hosting or external mutation qualification.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| MEM-001 | Memory | P0 | node test: empty valid | Empty private installation validates; no implicit repo records. |
| MEM-002 | Memory | P0 | node test: shape | Closed record shapes, invalid versions, timestamps, duplicate IDs and type mismatches rejected. |
| MEM-003 | Memory | P0 | node test: identities | Repository and project identities distinct; stable repo ID retains rename history. |
| MEM-004 | Memory | P0 | node test: evidence | Relationship endpoints and observation evidence resolve; proposals remain proposals. |
| MEM-005 | Memory | P0 | node test: authority | Observed status and owner lifecycle separate; unapproved decision not treated as owner truth. |
| MEM-006 | Memory | P0 | node test: history | Append preserves prior events; reject mutation, duplicate IDs and stale base. |
| MEM-007 | Memory | P0 | node test: conflict | Simultaneous contradictory observations shown separately; supersession constrained to same subject/field. |
| MEM-008 | Memory | P0 | node test: freshness | Stale values explicitly marked; partial scan does not supersede complete evidence. |
| MEM-009 | Memory | P0 | node test: development | Released/delivered observation requires commit and source evidence; proposals not promoted. |
| MEM-010 | Memory | P0 | node test: privacy | Unknown credential fields and common token patterns rejected; private output only, no IO. |
| MEM-011 | Memory | P1 | node test: deterministic | Same records and explicit clock/revision produce same sorted projection; no mutation. |
| MEM-012 | Memory | P0 | node test: receipt | Operation receipt scope and outcome checked; observation must reference scan and subject in scope. |
| MEM-013 | Memory | P0 | node test: chronology | Superseding record must be later; no cycles; conflicting owner decisions remain explicit. |
| MEM-014 | Memory | P0 | node test: hostile input | Reject prototype keys, oversized records, unsupported values, and malformed refs. |

## v0.0.0.4 discovery and refresh checks

Synthetic transport and pure staging only; live auth and persistence are deferred.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| DISC-001 | Discovery | P0 | Node or Python fixture | Scoped enumeration and pagination. |
| DISC-002 | Discovery | P0 | Node or Python fixture | Stable ID deduplication and rename. |
| DISC-003 | Discovery | P0 | Node or Python fixture | Missing access retained as unknown. |
| DISC-004 | Discovery | P0 | Node or Python fixture | Partial page failure preserves complete history. |
| DISC-005 | Discovery | P0 | Node or Python fixture | HTTP authorization denial and safe errors. |
| DISC-006 | Discovery | P0 | Node or Python fixture | Rate limit retry hints, no automatic retry. |
| DISC-007 | Discovery | P0 | Node or Python fixture | Hostile pagination URL rejected. |
| DISC-008 | Discovery | P0 | Node or Python fixture | Bounded pagination and conflicting duplicates. |
| DISC-009 | Discovery | P0 | Node or Python fixture | Invalid or credential-like metadata excluded. |
| DISC-010 | Discovery | P0 | Node or Python fixture | Revision and installation binding. |
| DISC-011 | Discovery | P0 | Node or Python fixture | Operation receipt and readback reconciliation. |
| DISC-012 | Discovery | P0 | Node or Python fixture | Fetch transport GET-only, redirect rejection. |
| DISC-013 | Discovery | P0 | Node or Python fixture | Empty scope and unsupported lifecycle. |
| DISC-014 | Discovery | P0 | Node or Python fixture | Malformed response and unsafe numeric identity. |
| DISC-015 | Discovery | P0 | Node or Python fixture | Python/TypeScript fixture parity. |

## v0.0.0.5 mapping checks

Synthetic graph and grouping behavior, not browser rendering or live account qualification.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| GRAPH-001 | Mapping | P0 | Node unit test | Distinct repository and project identities. |
| GRAPH-002 | Mapping | P0 | Node unit test | Evidence-bound directed proposal. |
| GRAPH-003 | Mapping | P0 | Node unit test | Uncertain inference remains proposed. |
| GRAPH-004 | Mapping | P0 | Node unit test | Explicit owner acceptance and supersession. |
| GRAPH-005 | Mapping | P0 | Node unit test | Reject unrelated or future evidence. |
| GRAPH-006 | Mapping | P0 | Node unit test | Reject stale revision and invalid endpoints. |
| GRAPH-007 | Mapping | P0 | Node unit test | Preserve contradictory owner membership. |
| GRAPH-008 | Mapping | P0 | Node unit test | Deterministic private map and legend. |
| GRAPH-009 | Mapping | P0 | Node unit test | Cycles and isolated nodes. |
| GRAPH-010 | Mapping | P0 | Node unit test | Bounded layout and traversal. |
| GRAPH-011 | Mapping | P0 | Node unit test | Accessible list includes all edges. |
| GRAPH-012 | Mapping | P0 | Node unit test | Partial scan and stale evidence visibility. |
| GRAPH-013 | Mapping | P0 | Node unit test | Detached output and privacy boundary. |
| GRAPH-014 | Mapping | P0 | Node unit test | Historical confirmation not current. |
| GRAPH-015 | Mapping | P0 | Node unit test | Malformed input and duplicate identities. |

## v0.0.0.6 personal agent checks

Synthetic host bindings, not live host qualification.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| CAP-001 | Agent | P0 | Node unit test | Session identity and exact revision. |
| CAP-002 | Agent | P0 | Node unit test | Private installation and authorized scope. |
| CAP-003 | Agent | P0 | Node unit test | Missing capabilities and connector fallback. |
| CAP-004 | Agent | P0 | Node unit test | Sequential operation and overlap denial. |
| CAP-005 | Agent | P0 | Node unit test | Context recovery from canonical records. |
| CAP-006 | Agent | P0 | Node unit test | Pending refresh reconciliation. |
| CAP-007 | Agent | P0 | Node unit test | Unresolved effects block further staging. |
| CAP-008 | Agent | P0 | Node unit test | Read-only inspection and detached output. |
| CAP-009 | Agent | P0 | Node unit test | Evidence-backed advice and freshness. |
| CAP-010 | Agent | P0 | Node unit test | Owner priority distinct from advice. |
| CAP-011 | Agent | P0 | Node unit test | Explicit priority staging and reconciliation. |
| CAP-012 | Agent | P0 | Node unit test | Reject stale session and changed authority. |
| CAP-013 | Agent | P0 | Node unit test | Scoped refresh integration. |
| CAP-014 | Agent | P0 | Node unit test | Mapping integration. |
| CAP-015 | Agent | P0 | Node unit test | Unsupported requests and hostile text. |
| CAP-016 | Agent | P0 | Node unit test | Safe host failure and retry boundaries. |

## v0.0.0.7 dashboard checks

Synthetic private snapshots only; ordinary Chromium smoke tests, not hosted access qualification.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| DASH-001 | Dashboard | P0 | Node unit test | Canonical snapshot projection and revision. |
| DASH-002 | Dashboard | P0 | Node unit test | Private classification and exact envelope. |
| DASH-003 | Dashboard | P0 | Node unit test | Malformed canonical record rejection. |
| DASH-004 | Dashboard | P0 | Node unit test | Empty installation. |
| DASH-005 | Dashboard | P0 | Node unit test | Incomplete scope and unknown access. |
| DASH-006 | Dashboard | P0 | Node unit test | Stale and conflicting evidence. |
| DASH-007 | Dashboard | P0 | Node unit test | Repository and project directory filters. |
| DASH-008 | Dashboard | P0 | Node unit test | Graph and relationship identity. |
| DASH-009 | Dashboard | P0 | Node unit test | Owner decision and observation separation. |
| DASH-010 | Dashboard | P0 | Node unit test | Detached read-only data. |
| DASH-011 | Dashboard | P0 | Node unit test | File size and invalid input handling. |
| DASH-012 | Dashboard | P0 | Node unit test | Offline build and CSP. |
| DASH-013 | Dashboard | P0 | Chromium smoke test | Browser load and navigation. |
| DASH-014 | Dashboard | P0 | Chromium smoke test | Browser invalid replacement and clear. |
| DASH-015 | Dashboard | P0 | Chromium smoke test | Browser hostile text and no network. |
| DASH-016 | Dashboard | P0 | Chromium smoke test | Responsive viewport and accessible controls. |

## v0.0.0.8 product integration checks

Synthetic private installation and temporary Git repositories on public CI; no live GitHub credentials.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| INT-001 | Integration | P0 | Node integration test | Shared revision-bound snapshot and agent projection. |
| INT-002 | Integration | P0 | Node integration test | Private destination and export size. |
| INT-003 | Integration | P0 | Node integration test | Refresh to real Git commit and dashboard. |
| INT-004 | Integration | P0 | Node integration test | Priority commit and owner decision. |
| INT-005 | Integration | P0 | Node integration test | Partial scan retains prior observations. |
| INT-006 | Integration | P0 | Node integration test | Write capability absent or denied. |
| INT-007 | Integration | P0 | Node integration test | Stale expected head prevents write. |
| INT-008 | Integration | P0 | Node integration test | Prepare parent or content mismatch. |
| INT-009 | Integration | P0 | Node integration test | Non-force competing head rejection. |
| INT-010 | Integration | P0 | Node integration test | Ambiguous advance reconciled by exact readback. |
| INT-011 | Integration | P0 | Node integration test | Unapplied journal requires explicit discard. |
| INT-012 | Integration | P0 | Node integration test | Divergent readback retained as conflict. |
| INT-013 | Integration | P0 | Node integration test | Journal failure prevents ref mutation. |
| INT-014 | Integration | P0 | Node integration test | Single lane and competing journal claim. |
| INT-015 | Integration | P0 | Node integration test | Read denial and cross-installation recovery. |
| INT-016 | Integration | P0 | Node integration test | Evidence status and release boundaries. |

## v0.0.0.9 installation checks

Synthetic API responses and disposable Git repositories; no live adopter data or credentials.

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| PORT-001 | Installation | P0 | Node test | Empty private installation initialization. |
| PORT-002 | Installation | P0 | Node test | Public and internal repository refusal. |
| PORT-003 | Installation | P0 | Node test | Independent installation identity and source pin. |
| PORT-004 | Installation | P0 | Node test | Explicit scope validation. |
| PORT-005 | Installation | P0 | Node test | Existing branch refusal and create-only contract. |
| PORT-006 | Installation | P0 | Node test | Installation readback mismatch. |
| PORT-007 | Installation | P0 | Node test | Portable connector read and export. |
| PORT-008 | Installation | P0 | Node test | Repository rename and visibility recheck. |
| PORT-009 | Installation | P0 | Node test | Fixed origin and bounded API reads. |
| PORT-010 | Installation | P0 | Node test | Git blob integrity and strict path. |
| PORT-011 | Installation | P0 | Node test | No upstream or source writes. |
| PORT-012 | Installation | P0 | Node test | Durable journal atomic replacement. |
| PORT-013 | Installation | P0 | Node test | Exclusive lock and crash recovery boundary. |
| PORT-014 | Installation | P0 | Node test | Actual Git initialization and refresh through portable port. |
| PORT-015 | Installation | P0 | Node test | Lost response and reopen recovery. |
| PORT-016 | Installation | P0 | Node test | Package inventory excludes adopter state. |

## Phase II synthetic intelligence checks

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| INTEL-001 | Intelligence | P0 | Node test | Scope and identity. |
| INTEL-002 | Intelligence | P0 | Node test | Pagination and duplicates. |
| INTEL-003 | Intelligence | P0 | Node test | Branch head movement. |
| INTEL-004 | Intelligence | P0 | Node test | Tag and release distinction. |
| INTEL-005 | Intelligence | P0 | Node test | Issue and PR distinction. |
| INTEL-006 | Intelligence | P0 | Node test | Pinned tree and truncation. |
| INTEL-007 | Intelligence | P0 | Node test | Manifest evidence. |
| INTEL-008 | Intelligence | P0 | Node test | Partial and rate-limited collection. |
| INTEL-009 | Intelligence | P0 | Node test | Hostile data and endpoint safety. |
| INTEL-010 | Intelligence | P0 | Node test | Bounded deterministic batch. |
| HIST-001 | History | P0 | Node test | Deterministic migration. |
| HIST-002 | History | P0 | Node test | Reader versions. |
| HIST-003 | History | P0 | Node test | Batch provenance and scope. |
| HIST-004 | History | P0 | Node test | Replay and append only. |
| HIST-005 | History | P0 | Node test | Partial and conflict. |
| HIST-006 | History | P0 | Node test | As-of chronology. |
| HIST-007 | History | P0 | Node test | Version distinctions. |
| HIST-008 | History | P0 | Node test | Membership and dependency evidence. |
| HIST-009 | History | P0 | Node test | Search and freshness. |
| HIST-010 | History | P0 | Node test | Legacy projection and limits. |
| ADVIS-001 | Advice | P0 | Node test | Bounded overview. |
| ADVIS-002 | Advice | P0 | Node test | Project context. |
| ADVIS-003 | Advice | P0 | Node test | Development truth. |
| ADVIS-004 | Advice | P0 | Node test | Evidence next actions. |
| ADVIS-005 | Advice | P0 | Node test | Owner priorities. |
| ADVIS-006 | Advice | P0 | Node test | Dependency uncertainty. |
| ADVIS-007 | Advice | P0 | Node test | Comparison coverage. |
| ADVIS-008 | Advice | P0 | Node test | Resume and pending. |
| ADVIS-009 | Advice | P0 | Node test | Host denial and hostile text. |
| ADVIS-010 | Advice | P0 | Node test | Deterministic shared projection. |

## Phase III experience

| Case | Area | Priority | Suggested implementation | Expected outcome |
| --- | --- | --- | --- | --- |
| UX-001 | Experience | P0 | Node/browser synthetic check | Rich private snapshot contract and revision binding. |
| UX-002 | Experience | P0 | Node/browser synthetic check | Legacy snapshot compatibility and unsupported formats. |
| UX-003 | Experience | P0 | Node/browser synthetic check | Overview counts and honest empty/unknown states. |
| UX-004 | Experience | P0 | Node/browser synthetic check | Repository library filters and resource detail. |
| UX-005 | Experience | P0 | Node/browser synthetic check | Project membership and unresolved proposals. |
| UX-006 | Experience | P0 | Node/browser synthetic check | Branch/tag/release and development evidence. |
| UX-007 | Experience | P0 | Node/browser synthetic check | Timeline and historical inspection. |
| UX-008 | Experience | P0 | Node/browser synthetic check | Relationship map and equivalent accessible list. |
| UX-009 | Experience | P0 | Node/browser synthetic check | Priority and evidence-backed advice. |
| UX-010 | Experience | P0 | Node/browser synthetic check | Hostile input, blocked network and no browser persistence. |
| UX-011 | Experience | P0 | Node/browser synthetic check | Responsive keyboard and actual viewport checks. |
| UX-012 | Experience | P0 | Node/browser synthetic check | Shared projection parity and bounded large synthetic portfolio. |
| SYNCV2-001 | Synchronization | P0 | Node/browser synthetic check | Deterministic scoped refresh selection. |
| SYNCV2-002 | Synchronization | P0 | Node/browser synthetic check | No scope expansion or source writes. |
| SYNCV2-003 | Synchronization | P0 | Node/browser synthetic check | Immutable commit indicator reuse and changed-head recollection. |
| SYNCV2-004 | Synchronization | P0 | Node/browser synthetic check | Complete scan change/absence semantics. |
| SYNCV2-005 | Synchronization | P0 | Node/browser synthetic check | Partial/denied/rate-limit retention and retry hints. |
| SYNCV2-006 | Synchronization | P0 | Node/browser synthetic check | Replay and overlapping evidence idempotency. |
| SYNCV2-007 | Synchronization | P0 | Node/browser synthetic check | V1-to-v2 migration and compatible host readback. |
| SYNCV2-008 | Synchronization | P0 | Node/browser synthetic check | Canonical-only revision-bound persistence with actual disposable Git. |
| SYNCV2-009 | Synchronization | P0 | Node/browser synthetic check | Expected-head conflict and stale authority rejection. |
| SYNCV2-010 | Synchronization | P0 | Node/browser synthetic check | Journal interruption and ambiguous write reconciliation. |
| SYNCV2-011 | Synchronization | P0 | Node/browser synthetic check | Cross-session exclusion and safe unresolved state. |
| SYNCV2-012 | Synchronization | P0 | Node/browser synthetic check | End-to-end sync, agent, rich dashboard and previous regression compatibility. |
