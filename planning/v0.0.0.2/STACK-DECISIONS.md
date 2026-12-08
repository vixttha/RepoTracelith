# v0.0.0.2 — architecture stack decision record (proposed)

Baseline native review: [v0.0.0.1](../v0.0.0.1/STACK-RECOMMENDATION.md) and its original report ZIP. No application code was observed or qualified. This is an architectural recommendation, not a recorded owner approval.

- Core and UI: TypeScript on Node 24 LTS for mechanical core/build, React/Vite for browser views. Browser uses HTML/CSS/SVG and shared runtime-validated data contracts. Alternative: Python core plus TS UI; Go core adds compilation and an extra interface.
- GitHub adapter: initially propose TypeScript behind a small provider-neutral interface. Native Code Stack nominated Python; preserve that alternative. Compare synthetic paginated responses, partial-error semantics, stable identity, validation and packaging overhead before final selection. No real private data or token required. Select Python if the pilot shows materially better simplicity or reliability.
- Canonical memory: Git JSON records, Markdown human views; deterministic projections are replaceable. Alternative SQLite cache only after measured need, hosted DB deferred.
- Dashboard: first candidate is a static, self-contained browser viewer loaded from a reviewed distribution, accepting an explicitly selected private snapshot in memory; no automatic fetching, telemetry, persistent browser storage or credentials. Interactive dashboard is required; this is not a CLI-only product. Optional authenticated server deployment deferred pending provider security and cost review. GitHub Pages can publish a public shell only, never private data; private Pages requires Enterprise Cloud per GitHub documentation.
- Tests: existing Python engineering tools remain independent; product core/UI checks use TS test runner and browser tests once dependencies are pinned. Do not add product dependencies in this checkpoint.

References (official):
https://docs.github.com/en/rest/repos/repos
https://docs.github.com/en/rest/git/refs
https://docs.github.com/en/enterprise-cloud@latest/pages/getting-started-with-github-pages/about-privately-published-github-pages-sites
https://www.typescriptlang.org/docs/handbook/intro.html
https://react.dev/learn/thinking-in-react
https://vite.dev/guide/
https://nodejs.org/en/about/previous-releases

Open: owner approval of stack, adapter pilot, dashboard hosting/authentication, exact dependency pins and license. No changes to the native v0.0.0.1 report. 
