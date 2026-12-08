# RepoTracelith stack recommendation — v0.0.0.1

Status: advisory, owner approval pending. Code Stack v0.0.3 role-guided review; mechanical inventory executed successfully in public run 48128960853. Target main 3048879af05dcbbf56fe90d01fd5399abdd4bce4 contains only README.md. No observed application language or dependency.

## Component comparison
| Component | Recommend | Alternative | Rationale |
| --- | --- | --- | --- |
| Core and GitHub adapter | TypeScript on Node.js 24 LTS | Python 3.12+, Go | Share typed contracts with browser, fewer toolchains; runtime validation still mandatory. Python excellent for batch scripts but split UI contracts. Go adds build/adapter burden. |
| Dashboard | React + TypeScript + Vite, HTML/CSS | Vanilla TypeScript or Python-backed web UI | Component-driven searchable views and shared contracts; vanilla simpler for small MVP; React has dependency cost. |
| Canonical memory | Git-tracked JSON + Markdown | SQLite or hosted DB | Diffable, portable, accessible to repository connectors; SQLite may later be a disposable cache, never sole canonical truth. |
| Agent entry | AGENTS.md + Markdown skills, optional host-native bindings | Custom API/MCP/CLI | Connector-only access remains possible; avoid mandatory runtime. |
| Validation | JSON Schema, TypeScript tests, optional Python engineering tools | Custom schema formats | Runtime trust boundary and reproducible public CI. |
| Relationships | Typed edge records and SVG/list visualization | Graph database | Small portfolio can use in-memory graph; defer graph DB until measured need. |

## Constraints and open choices
GitHub REST pagination, permissions, rate limits and incomplete scans must be explicit. Private repository does not automatically imply privately published GitHub Pages. Do not deploy private records to public Pages, client bundles, logs or artifacts. Dashboard hosting/authentication, dependency versions and packaging remain owner decisions; use synthetic data only for public verification. Prefer browser dashboard with authorized private snapshot input and optional authenticated deployment; no mandatory always-on service. No personal access token in Git or browser bundle. BNAI Layers 1–3 proposed; no new required CLI/MCP. No approved language decision recorded.

## Primary sources (consulted 2026-12-08)
- https://www.typescriptlang.org/docs/handbook/intro.html — static type checking, not runtime validation.
- https://nodejs.org/en/about/previous-releases — supported runtime lines.
- https://react.dev/learn/thinking-in-react — component design and filtered tables.
- https://vite.dev/guide/ — browser build tooling and TS templates.
- https://docs.github.com/en/rest/repos/repos — authenticated repository discovery.
- https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites — access control is plan-dependent.
- https://docs.python.org/3/library/sqlite3.html — optional local cache, not canonical memory.

See goals.json for native Code Stack goal input. The exact original native ZIP containing REPORT.md, code-stack.json and receipt.json is retained in [native-code-stack-report.zip](native-code-stack-report.zip), with its hashes in [NATIVE-REVIEW-RECEIPT.json](NATIVE-REVIEW-RECEIPT.json). This file remains an agent-authored recommendation, not the native report. The native review recommends Python for the GitHub adapter; our TypeScript alternative requires owner review and a pilot. No stack approval is inferred.
