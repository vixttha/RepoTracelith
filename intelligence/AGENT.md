# Personal agent intelligence — WP-12

## Structured queries
Read-only overview, project, development, work, comparison, resume and advice packets over the shared v2 history. Evidence locators, observation clocks, per-resource coverage, separate owner priorities and uncertainty are preserved. A project aggregates only owner-confirmed memberships. No invented production version, productivity score or automatic work assignment. Identical records from overlapping complete scans count once in open-work metrics; their corroborating evidence locators are retained. Open work is not a blocker; proposed dependencies remain uncertain. Existing data does not contain a dedicated blocker declaration, so this interface explicitly reports that limitation.

## Host contract
openIntelligence binds private installation identity, exact revision, full-installation read scope and trusted host-declared pending state. It rereads authority and content on every query, uses one session lane, and gives only reconciliation suggestions when pending state is unresolved. No writes, no source changes, no new agent or meta prompt. Host must actually enforce authorization; tested synthetic only. ChatGPT.com, Codex, Claude Code and others remain unqualified. Queries have top-level item limits and a fail-closed 8 MiB packet cap; nested detail may require narrowing. The current offline dashboard consumes derived v2 rich snapshots and supports the explicit legacy projection for compatibility. No actual LLM or live adopter installation.

## Development revision v0.0.1.1

The `briefing` query adds a bounded recent-event window (optional `since`, default preceding 24 hours), mutually exclusive per-resource coverage counts, owner priorities, project context and suggestions. Event clocks describe recorded evidence, not work completed. Pending recovery suppresses other suggestions. No productivity ranking or invented priority. `openPortfolio.portableQuery` accepts `{format:1,classification:"private",host,revision,query}`; exact revision and private grant are checked by the existing bound session. Host labels are caller declarations, including Gemini, and do not establish authentication or live qualification. The portable envelope rejects malformed query values, invalid time windows and fields outside the selected query kind before accessing the host; subject existence is checked against the authorized installation.

## Development revision v0.0.1.2

Five additional private, read-only query kinds:

- `activity`: recorded state transitions, new observations, provider-reported events and uncertainty; identical complete re-observations do not create new changes.
- `accomplishments`: counts and meaningful recorded events, not a productivity score. Reported merges, releases, prereleases, observed issue closures and recorded milestones are separate categories; they may overlap and must not be summed as work completed.
- `continuity`: recorded checkpoint candidates, explicit unknown/conflict state, open work, proposed development, applicable decisions and evidence coverage.
- `decisions`: current accepted decision groups, conflicts, superseded accepted records and proposals; only lifecycle, priority and membership are represented.
- `focus`: bounded explainable suggestions with explicit subject owner priority and recovery precedence; no automatic assignment or source writes.

Activity and accomplishment queries accept optional canonical UTC `since` (default preceding 24 hours). The interval is (since, at]; host supplies day/week boundaries in UTC. Only evidence ingested by at participates. Branch moves and closures use observation clocks; provider merge and release events use reported event clocks, with observation locators. Complete same-clock disagreement or partial coverage is not a reliable comparison frame; absence in a complete scan does not prove deletion. First discovery is not an accomplishment. Incompatible historical provider event claims are excluded from event counts, including conflicting publication classifications where the actual promotion time is unknown. Contradictory receipts are retained in uncertainty output. Focus returns accepted priority context even when no action is justified. Current confirmed membership controls project aggregation, not historical attribution. Repository IDs are unique in portfolio totals. Counts concern recorded evidence, not actual complete activity. Existing eight query contracts and private host binding remain intact.
