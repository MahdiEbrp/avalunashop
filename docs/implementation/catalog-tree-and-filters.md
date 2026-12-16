# Storefront category tree and unified listing filters

Base: `97304d522281a7e141bee0c7663392c85d97243d`.

## Implemented

- A shared server category query builds the root-reachable active hierarchy and counts **distinct published products in each subtree**. Direct and descendant assignments cannot double-count a product. Empty, orphaned, cyclic and inactive-ancestor branches are excluded from navigation; there is no nine-category truncation.
- Counts include published unavailable products, matching the default catalogue's availability policy. The sidebar explicitly labels these as total published branch counts, not live counts under the shopper's other filters.
- Aggregation runs in PostgreSQL rather than loading all product memberships into JavaScript. React `cache` deduplicates the category read within a server request (layout + listing); no cross-request TTL/tag cache was introduced.
- Desktop navigation shows only roots in its rail, and nested descendants in the preview. Leaf preview behavior remains bounded by the existing latest-product query. Mobile navigation keeps nested expandable branches and closes on category navigation. Escape in the desktop menu restores trigger focus.
- Parent product filters use ids of the selected category and its active, nonempty descendants. New menu/sidebar selections use stable ids. Incoming exact-title category and brand links continue to work; search forms, facet links and pagination retain their selections. Unknown categories match no products rather than removing the filter. Id matches take precedence over title matches.
- Category tree, brand picker, availability and attribute/numeric filters share one right-side RTL desktop panel. On phones the same filter subtree mounts inside the existing Radix-backed bottom drawer, with Escape/close and explicit focus restoration. Sorting stays above results. Without hydration, the server-rendered filter panel remains inline.
- Category changes clear stale category-dependent attribute/range/expanded-facet state and pagination, retaining search, brand and sorting. Brand changes retain other filters and reset pagination. Existing comboboxes use ids as command values, searchable title keywords and trigger-width popovers.
- No Prisma schema, dependency, payment, shipping or production data changes.

## Local evidence

- 270 targeted tests passed across 14 files (combined runs).
- `tests/unit/lib/storefront-categories.test.ts` executes the **actual SQL template supplied by the production loader** against PGlite (PostgreSQL WASM), not a separately transcribed SQL query. Fixtures cover electronics → mobile → Samsung, a product assigned to multiple levels, a leaf-only product, drafts, inactive ancestry, empty/orphan/cyclic branches and eleven additional roots.
- Listing tests assert the parent subtree predicate reaches the real page query construction, id/title compatibility, brand-id priority, pagination/search preservation, category facet resets and one filter panel.
- DOM interaction tests cover nested mobile expansion, stable links, drawer Escape/focus restoration and root-vs-child desktop placement.
- Application and test TypeScript checks passed.
- ESLint on all changed/new TypeScript files passed without warnings; `git diff --check` passed.
- Full repository lint was attempted but exceeded the 180-second command window without a result and was stopped; it is **not** recorded as passing.

## Remaining gates / out of scope

This is not browser or staging acceptance. No live Next/browser screenshots, 360px/light/dark visual check, production query profiling, full test/coverage gate, CI run, deployment or production writes were performed. JS DOM tests do not prove actual browser layout/native details rendering. Representative catalogue scale needs query-plan/latency measurement before a performance claim.

Brand selection remains single-select. Dynamic category/brand counts under all other active facets, category-title uniqueness removal, schema/slug migration, category artwork/icon picking, CMS and shipping/location work are separate follow-ups. Existing title-based links outside the menu/sidebar remain supported rather than being redirected en masse.
