# Technology decision and limits

Status: owner-approved Option C in RT-ERF-001 r1 (v0.0.1.8); historical state: owner selection unrecorded.

| Alternative | Strength | Cost |
|---|---|---|
| TypeScript on Node 24, plain browser JavaScript | Existing shared runtime and viewer contracts; no package dependencies | Node required for mechanical execution; runtime type stripping is not static type checking |
| Python-led runtime or adapter with JavaScript viewer | Standard-library JSON support; strong scripting ecosystem | Additional runtime and cross-language parity burden; no proven end-to-end replacement |

Retain and refine the current TypeScript/Node 24 and dependency-free HTML/CSS/JS. Canonical memory remains validated JSON and Git; existing Node and Python verification and pinned dependency-free ZIP distribution remain authoritative. Do not rewrite merely to introduce a second language. Existing Python adapter parity is engineering evidence, not equivalent runtime qualification. Native Code Stack reports and the previous synthetic pilot should remain separately pinned; new archive receipts are required before claiming a fresh native review.

Official references: https://nodejs.org/download/release/latest-v24.x/docs/api/typescript.html (native type stripping without static type checking); https://docs.python.org/3.12/library/json.html (Python JSON and untrusted-data size guidance); https://docs.github.com/en/rest/git/refs (Git refs); https://docs.github.com/en/graphql/reference/commits (commit APIs).

Untested assumptions: actual named-host auth, production adapter semantics, fully populated large portfolios, cross-browser/accessibility certification, and live deployment. No paid service, mandatory custom CLI or MCP is selected.
