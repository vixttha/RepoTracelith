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

Activity and accomplishment queries accept optional canonical UTC `since` (default preceding 24 hours). The interval is (since, at]; host supplies day/week boundaries in UTC. Only evidence ingested by at participates. Branch moves and closures use observation clocks; provider merge and release events use reported event clocks, with observation locators. Complete same-clock disagreement or partial coverage is not a reliable comparison frame; absence in a complete scan does not prove deletion. First discovery and baseline re-establishment after a disputed scan are not accomplishments. Incompatible historical provider event claims are excluded from event counts, including conflicting publication classifications where the actual promotion time is unknown. Contradictory receipts are retained in uncertainty output, including earlier partial claims when a later complete scan reports a competing provider event. Project continuation rows describe project-level records and identify confirmed member subjects for repository work and coverage; a bounded member list is not proof of empty work. Conflict suggestions disclose when checkpoint evidence is truncated. Focus returns accepted priority context even when no action is justified, and identifies conflicting accepted lifecycle or membership decisions as reconciliation suggestions. Current confirmed membership controls project aggregation, not historical attribution. Repository IDs are unique in portfolio totals. Counts concern recorded evidence, not actual complete activity. Existing eight query contracts and private host binding remain intact.

## Development revision v0.0.1.3

Four new queries: `memory_search` (optional text search), `memory_history` (current groups, conflicts, superseded history), `checkpoint` and `handoff` (bounded continuation context). Existing 13 kinds remain compatible; continuity, decisions and focus expose additional advanced memory in v3. Handoffs bind to the private memory revision and never grant authority. Explicit unresolved blockers suppress a proposed continuation action. Missing or conflicting checkpoints remain unknown. Old schema queries report advanced memory unavailable. See [memory format](../history/README.md).

## Development revision v0.0.1.7 — Universal Agent Adoption

Use the public `adoptionDiscovery()` export in `src/agent/intelligence.ts` to locate the common runtime, modes, profiles and query names. It reports the development revision, not an installation or verified source pin. Verify the source checkout or package manifest independently; the frozen official ZIP predates this interface. Discover a private installation only from an explicitly authorized locator (stable provider repository ID, installation UUID, canonical branch, exact revision). Never enumerate an account by default.

### Adoption modes

| Mode | Route | Limits |
| --- | --- | --- |
| Documentation | Read this guide and public discovery | No private data or authority |
| Connector | Authorized pinned canonical JSON/Markdown inspection | No claim of runtime execution, full read scope and identity must be established by trusted host |
| Runtime | Node 24 with openPortfolio and an authorized read binding | Actual read-only queries; optional source transport |
| Trusted integration | Same runtime with existing WritePort | Facility presence is not permission; explicit revision-bound approval and journal checks for every effect |

Host labels ChatGPT.com, Codex, Claude Code, Gemini, Antigravity and Other are descriptive and unqualified. ChatGPT.com: use authorized connector inspection, or actual runtime when supplied. Codex and Claude Code: use authorized connector or Node runtime if available. Gemini and Antigravity: use the same authorized data and runtime routes if actually present. Other: same contract, no provider-specific assumptions. No mandatory CLI, custom MCP, local PC, LLM API or paid service. No activation prompt. All six paths share the same capability semantics.

### Private context request

Call `openPortfolio(host,target).adopt(input)` after binding the authorized installation. Input: {format:1,classification:"private",host:"Codex",revision:exactHead,profile:"continuation",at:utc,maxAgeMs:86400000,subjects:[repositoryId],limit:20,maxBytes:262144}. A caller-supplied host label is never authentication. Unknown fields, malformed values, public destinations and stale revisions are rejected. The host must provide current clock and full read authorization. The response includes recorded installation source pin, current product identity, mode, capabilities, pending state, bounded sections and omissions. It is a private read-only packet, not canonical memory or execution authority. No grant reference or token is included in the orientation metadata.

Profiles: orientation (identity and facilities), portfolio (overview and briefing), project (one repository or project, development and work), assignment (one subject, work, decisions and memory search), continuation (one subject, handoff, continuity and resume), recovery (focus only). Subject selection uses the existing engine's confirmed membership rules. A profile may omit a whole query section if it exceeds the caller's byte budget; never truncate JSON or pretend omitted data is empty. Increase the bounded budget or use the existing narrower query and limit to request more evidence. Limit 1–200; byte budget 4 KiB–8 MiB, default 256 KiB. Existing per-query nested truncation is retained. Pending recovery prevents execution authority and suppresses the existing continuation action; historic records remain evidence, not commands.

Connector-only hosts may read authorized canonical data without running Node, but cannot attest actual query results. The runtime helper can explicitly describe a connector fallback with no computed sections; it does not authenticate a connector. All executable adoption goes through the bound read interface. Existing portableQuery remains compatible. A new session must reacquire current revision, read grant and pending state; earlier packets and handoffs cannot grant writes. To preserve progress use the existing recordMemory or synchronization methods only with fresh explicit authorization. No canonical schema, write protocol or dashboard format change.

Orientation performs no portfolio intelligence query; a connector fallback emits no computed query sections. Scoped requests validate subjects against the existing dated projection. Empty explicit subject lists are rejected rather than silently widening to the whole portfolio. Query sections retain their engine limitations, evidence references and existing nested truncation. The historical portable query packet retains its original host matrix; the new discovery interface describes all six paths. Public discovery is independent of private installation access and its enumerations cannot be mutated by consumers.

For continuation, the top-level continuation.next_action is a recorded suggestion derived only from an included handoff result. It is null when the handoff is omitted, stale, conflicting or recovery blocks it; checkpoint-only next-action fallback is suppressed within this profile. Existing individual query semantics are unchanged. The public discovery version fields follow packaged product metadata rather than an independently maintained revision constant.
