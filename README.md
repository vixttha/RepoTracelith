# RepoTracelith

**A personal GitHub portfolio intelligence and continuity system.**

RepoTracelith helps an owner understand multiple repositories and projects, preserve development evidence, and resume work without depending on prior chat memory. It is built around three cooperating components:

- **Agent:** structured portfolio queries, evidence-bound advice and owner-authorized private metadata effects.
- **Private memory:** a revision-pinned Git record with append-only history, repository identity, project relationships and synchronization receipts.
- **Dashboard:** a standalone offline HTML viewer of an explicitly selected private snapshot.

The public source and development package contain reusable code and documentation only; adopter state belongs in a distinct private installation. A source repository is read-only. The product does not automatically schedule scans, mutate tracked repositories, infer completion from open work, or select owner priorities.

## Status

**v0.0.1 — First Complete Product.** Read `VERSION` for the authoritative product identity. A pre-adoption candidate build is not a published release; consult [GitHub Releases](https://github.com/vixttha/RepoTracelith/releases) for official publication. Named-host qualification and actual GitHub write adapters remain outstanding. The product is verified for pre-adoption evaluation, not live installation.

## Architecture and use

Use the v2 memory interface for structured queries, rich snapshots and scoped synchronization. The older v1 interface is retained for compatibility and migration. A fresh v2 genesis is explicitly selected with `schemaVersion: 2`. Existing installations are not implicitly upgraded. Host-neutral write effects require trusted authorization, exclusive locking, durable journaling, exact-head compare-and-swap and verified readback. The optional GitHub REST adapter reads only. Credentials stay with the host.

See [installation and recovery](installation/README.md), [agent queries](intelligence/AGENT.md), [synchronization](synchronization/README.md), [history](history/README.md), [dashboard experience](dashboard/EXPERIENCE.md) and [candidate operation](docs/PRODUCT.md). See [rights and distribution status](docs/RIGHTS.md).

## Offline viewer

An engineering checkout uses Node.js 24 to build the standalone dashboard: `npm run build:dashboard`. The packaged product includes the resulting HTML in `dashboard/repotracelith.html`. Open it locally and select the separate fictional `synthetic-portfolio.json` demo supplied in the verification artifact, or an independently authorized private snapshot. No server, browser credential or network request is needed. Digest verification detects corruption, not source authenticity.

## Verification and limits

Development checks use Node's built-in test runner, disposable Git repositories, synthetic provider responses and ordinary Chromium smoke tests. No real portfolio adoption or named-host compatibility is claimed. The current REST Contents transport limits memory to 1 MiB; canonical history and rich export have 8 MiB caps. Actual supported capacity depends on evidence volume, not repository count. Do not discard historical evidence to bypass these limits.

## Licensing

RepoTracelith is licensed under the [PolyForm Strict License 1.0.0](LICENSE). It permits the noncommercial and other qualifying uses specified in its terms, but grants no general permission to modify or redistribute the software. Commercial use or other rights outside those terms require a separate grant, subject to applicable law. See the rights record for license scope; official publication is established by the tagged GitHub release, not by this file.
