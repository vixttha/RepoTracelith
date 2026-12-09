# Dashboard experience — WP-13

## Rich presentation — released format 2
The same single-file offline dashboard accepts legacy format 1 or derived format 2. exportRich uses historyView and queryIntelligence; the browser validates a SHA-256-bound projection and renders eight navigable views, status/search filters, paginated evidence and map/list. No canonical origin bytes, approval/authority references or raw repository bodies. Overview explicitly limited to recent events and suggestions; advice totals disclose truncation. Format 1 remains legacy-only. The envelope digest detects accidental changes, not authentic provenance; private designation is a declaration, not authentication. Host must authorize export. Detail and whole-export limits fail closed; no canonical compaction. 

## Usage and verification
Build with node tools/build-dashboard.mjs; tests/experience-fixture.mjs produces fictional demo JSON. Select file in viewer. Browser holds data in memory, no persistent storage/network/credentials. Text-only detail rendering, graph caps with paginated list, keyboard focus and measured viewport smoke. No accessibility certification or live authentication. The existing v2 history remains Node-side, not bundled into browser. UX-001–012 synthetic cases, prior tests retained. No installation.

## Development revision v0.0.1.1

The rich viewer adds exact repository/project subject filtering across views, combined with text and status filters. Subject selection persists across rich tabs and resets when clearing/loading data. The relationship drawing shows edges touching the selected subject; list search/status do not filter the drawing. Existing snapshot formats remain unchanged. No data writes or network access.

## Development revision v0.0.1.4 — Dashboard 2.0

Use openPortfolio.dashboardSnapshot(at, maxAgeMs, since, "private") or exportDashboard(history, revision, at, maxAgeMs, "private", since, pending) to produce format 3. Formats 1 and 2 remain readable. Format 3 provides twelve views: command center, projects, repositories, development, activity, timeline, ecosystem map, comparison, memory library, continuity, focus and coverage. All records are derived from the existing engine or validated history. Export supports up to 200 subjects; format 2 is available for larger portfolios. Size limits remain 8 MiB and 64 KiB per detail. The activity engine exports at most 200 events and 200 uncertainty groups, with totals and explicit omission counts. UTC window filters only affect exported rows and chart; full-window all-subject accomplishment totals do not change. Date inputs clamp to the exported window. No productivity scores or inferred production versions.

Confirmed project membership expands subject filters to member repositories. Compare 2–8 subjects; unknown counts remain unknown. Memory library exposes all eight record types, conflicts, supersession and related record references. Explicit blockers, stale handoffs and pending state remain visible; continuation never confers authority. Some evidence references may be absent from the bounded projection. Historical approval and authority references are omitted, but arbitrary free text remains private and must be reviewed before sharing. Map zoom/pan/fit and keyboard node selection coexist with the filtered list. Theme, density and overview panel selection are session-only and reset on replacement/clear. No network, CDN, persistent storage or live service. Browser digest is integrity, not authentication. Existing canonical schemas and query contracts unchanged.

Merge review: installation recovery suggestions remain visible under subject filters; project-level continuation actions identify their actual record subject. Stale handoffs are visible in summary rows. Format 3 validation reconciles comparison rows, recorded graph edges and pending recovery with their corresponding projections. Timeline sorting uses recorded/ingestion clocks when available. Inferred dependency suggestions remain list-only. Metrics-only presentation hides record detail as well as the list.

## Current workspace guide

Original official release: formats 1 and 2 (eight rich views). Current candidate: format 3 plus compatibility.

| Workspace | Reading task |
| --- | --- |
| Command center | Overview, recorded coverage and pending work |
| Projects | Confirmed membership and proposals |
| Repositories | Stable identity, observed and owner status |
| Development | Branch/tag/release and version evidence |
| Activity | Recorded events, windows and uncertainty |
| Timeline | Observation and record chronology |
| Ecosystem map | Typed directed relationships and list |
| Comparison | Compare 2–8 subjects with coverage context |
| Memory library | Eight record types, conflicts and supersession |
| Continuity | Handoffs, checkpoints, blockers and recovery |
| Focus | Suggestions, not automatic owner priorities |
| Coverage | Complete, partial, unknown and stale evidence |

Format 1 is legacy-only, 2 is derived rich, 3 is derived bounded. Do not load raw canonical v2/v3 JSON. Browser cannot authenticate files or contact GitHub. Format 3 cap: 200 subjects, 8 MiB total, 64 KiB per detail; narrow or use format 2. Unknown/truncated is not zero. [Candidate walkthrough](../docs/PRODUCT.md#current-candidate-walkthrough). No network, persistent storage or credentials; clear is not secure erasure.
