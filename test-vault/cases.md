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
