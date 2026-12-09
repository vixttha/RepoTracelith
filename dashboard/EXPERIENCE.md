# Dashboard experience — WP-13

## Rich presentation
The same single-file offline dashboard accepts legacy format 1 or derived format 2. exportRich uses historyView and queryIntelligence; the browser validates a SHA-256-bound projection and renders eight navigable views, status/search filters, paginated evidence and map/list. No canonical origin bytes, approval/authority references or raw repository bodies. Overview explicitly limited to recent events and suggestions; advice totals disclose truncation. Format 1 remains legacy-only. The envelope digest detects accidental changes, not authentic provenance; private designation is a declaration, not authentication. Host must authorize export. Detail and whole-export limits fail closed; no canonical compaction. 

## Usage and verification
Build with node tools/build-dashboard.mjs; tests/experience-fixture.mjs produces fictional demo JSON. Select file in viewer. Browser holds data in memory, no persistent storage/network/credentials. Text-only detail rendering, graph caps with paginated list, keyboard focus and measured viewport smoke. No accessibility certification or live authentication. The existing v2 history remains Node-side, not bundled into browser. UX-001–012 synthetic cases, prior tests retained. No installation.

## Development revision v0.0.1.1

The rich viewer adds exact repository/project subject filtering across views, combined with text and status filters. Subject selection persists across rich tabs and resets when clearing/loading data. The relationship drawing shows edges touching the selected subject; list search/status do not filter the drawing. Existing snapshot formats remain unchanged. No data writes or network access.
