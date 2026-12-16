# Category discovery artwork and homepage hierarchy

Base: `b039e5f9db3fbd2e2308cad65b928b52cf29e1b8` (PR #159).

## Changes

- Include the existing category image column in the shared recursive PostgreSQL read. The tree retains artwork at every depth without another category query.
- A shared `CategoryLabel` renders a sized, decorative 32px thumbnail and the category name. Desktop roots and nested mega-menu links, mobile category links and the listing category sidebar reuse it. The existing safe-media/Unicode-initial fallback renderer remains authoritative; adjacent text names the link without duplicate image narration.
- Homepage shortcuts and category tiles now select **roots** from that same hierarchy, rather than a flat direct-product-only category query. A parent whose products exist only on descendants remains discoverable. Counts are the shared distinct published-subtree totals (including unavailable published products), consistent with the default listing and menu.
- Keep homepage discovery bounded to 12 root tiles and 10 shortcuts. This is a homepage layout limit, not a navigation truncation; the full tree remains in the menus/sidebar.
- Reuse the request-scoped React cache for layout, listing and homepage consumers. No persistent cache contract, database schema, dependency, API permissions, payments or shipping behavior was changed.

## Local validation

- **186 tests passed across 12 files** in the final combined run.
- **100% statements, branches, functions and lines** for six selected production modules: shared category label, desktop mega menu, mobile category drawer, catalogue sidebar, shared SQL category loader and pure category-tree helpers. Repository thresholds/exclusions are unchanged; this is a scoped local result, not full-suite coverage.
- The actual SQL template was executed in PGlite with root and third-level artwork. Existing duplicate-product, inactive ancestry, draft, cycle, orphan and >9-root cases remain covered.
- DOM regressions assert root and nested artwork, stable links, sidebar image propagation and homepage root-only discovery with subtree counts.
- Application/test TypeScript checks, changed-file ESLint and `git diff --check` passed.

## CI observation for the previous release

Main run `49760484175` (PR #159 merge) had **successful quality, lint, server-unit and client-unit jobs** at the last inspection; e2e was still running. Thus the previous quality failure has a subsequent green quality job, but the entire main run was not yet declared successful. These results do not apply to the unpushed changes in this document.

## Remaining acceptance gates

No live browser, screenshot comparison, real storage upload, production query profiling, full-repository lint/full-suite coverage, new CI run or deployment was performed here. Tests exercise real SQL in PostgreSQL WASM and component/page behavior with mocked surrounding application data, not a full browser-to-database flow. Check thumbnails and long titles at mobile/desktop sizes, light/dark themes and keyboard focus in staging before visual acceptance.

Persisted icon picking, shortcut visibility/order controls, CMS and location/shipping work remain separate follow-ups. No production data was read or written by these tests.
