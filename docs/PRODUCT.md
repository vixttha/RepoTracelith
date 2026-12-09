# v0.0.1 operation and recovery

The v0.0.1 first complete product is verified for ordinary pre-adoption evaluation. A candidate build is not a published release. No live installation, production upgrade, publication, or source repository mutation is authorized by this guide.

## Quickstart

1. For offline evaluation, use the packaged dashboard/repotracelith.html and a fictional snapshot. Open the file directly, select a private-classified synthetic JSON snapshot, verify the revision, and use the eight views. Clear the viewer before switching datasets.
2. For runtime evaluation, use Node.js 24 from the extracted package directory. Read VERSION and package-manifest.json; check the pinned source commit and SHA-256 inventory. No npm dependencies are required. Do not install through npm: its package is private.
3. The private-installation protocol requires a distinct initialized private repository, a stable provider ID, independent installation UUID, explicit scope and upstream source pin. Select schemaVersion: 2 for fresh v2 memory; legacy callers may use schema 1. Actual adoption is separate from preparing this candidate. The host must verify source and target identity and owner approval.
4. Use openPortfolio.query for overview, project, development, work, compare, resume and advice; use plan and sync for bounded source collection, and richSnapshot for private export. A read-only host lacks a persistence port. The older inspect/map/advise/snapshot methods are legacy compatibility paths and omit v2 evidence.
5. An authorized host write port can call metadata for repository registration, project creation, evidence-bound membership proposal, explicit acceptance and lifecycle changes, or priority for owner priority decisions. An accepted membership requires a prior proposal. A proposal may cite an existing legacy observation ID or the repository identity evidence ID exposed by the v2 overview and snapshot. For a rich ID, the compatibility observation is materialized only from the exact complete, already recorded repository receipt; its deterministic ID and source locator are checked against that receipt. No additional provider scan, automatic confirmation or history rewrite occurs. No automatic confirmation, scope expansion, or source writes.

## Host capability matrix

| Host | Canonical read | Runtime execution | Write port | Live qualification |
|---|---|---|---|---|
| ChatGPT.com | Connector-like read contract | Host dependent | Not provided | Unqualified |
| Codex | Connector or shell contract | Host dependent | Not provided | Unqualified |
| Claude Code | Connector or shell contract | Host dependent | Not provided | Unqualified |
| Other | Authorized JSON/Markdown | Node 24 optional | Trusted host contract only | Unqualified |

A connector-only host can inspect the exact authorized private revision and provide a bounded read-only explanation using canonical JSON and the documented contract. It must disclose missing mechanical capabilities rather than simulate persistence or claim verified runtime behavior.

## Recover rather than retry

If a write response is lost, reopen the same installation and inspect the durable journal via recover. A committed receipt requires exact candidate readback, original parent, canonical-only delta, and successful journal clear. A not-applied receipt may be discarded only with explicit resolution authority; a conflict needs investigation. Unknown means no trustworthy journal capability or unresolved information. Never force a ref, overwrite history or delete a stale lock while a writer may still be active.

The optional POSIX journal requires a trusted private persistent volume. Distributed locking, power-loss recovery and provider write adapters are not qualified. A GitHub Contents read is limited to 1 MiB; the canonical history and snapshot budget is 8 MiB. Narrow queries; do not discard evidence or silently widen scope.

## Upgrade

Retain the original installation version and source pin as provenance. The first authorized v2 sync migrates exact original v1 bytes, not an inferred reconstruction. Preserve old commits, verify a proposed migration against the exact head, and reconcile lost responses before retrying. No automatic live upgrade is provided. The v0.0.1 version identity does not publish a release or establish live adoption. The read-only adapter and host-neutral installer remain available for authorized evaluation.
