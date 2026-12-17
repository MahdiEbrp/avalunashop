# Category hierarchy follow-up

## Audit of the reported logic

The current storefront already uses `getStorefrontCategories` and its recursive
SQL, not `category.findMany(...take: 9)`. It counts distinct published product ids
across active, root-reachable subtrees. Roots with populated descendants remain
visible; inactive ancestry, orphans and cycles are excluded. Storefront URLs use
category ids (legacy title URLs are accepted). Product listing predicates include
all selected descendants. Desktop rails contain roots and mobile navigation
expands nested branches. Existing tests cover more than nine roots and duplicated
ancestor/descendant product relations without double counting.

## Changes in this phase

- Added `product-category-assignment.ts`. Product create and explicit multi-category
  edits discard selected ancestors when a selected descendant exists, including
  paths with unselected intermediate nodes. Independent branches and siblings are
  preserved. A single selected category does not require a hierarchy query.
  Cyclic ancestry is not guessed at or silently erased.
- Existence validation still precedes normalization. Publishing checks receive
  the normalized assignments; inherited attribute resolution remains unchanged.
- Unrelated edits do not silently rewrite existing category relations. No historic
  assignments were bulk-modified, and no live product/store writes were made.
- Desktop preview now lays out second-level branches in responsive grouped
  columns, retaining vertically nested third-level links and the existing view-all
  parent link. Product previews remain a leaf fallback.
- Added exact Samsung A15 coverage: one direct Samsung relation, counts of one
  for Samsung/mobile/electronics, and descendant selection returning the product
  for each ancestor. This executes the actual production category SQL via PGlite.
  Separate route tests (Prisma doubles) verify create/connect and edit/set only
  Samsung when all three levels were submitted. This is not end-to-end browser
  acceptance of an admin-created product.

## Tailwind maintenance alternative

The repeatedly failing `npx @tailwindcss/upgrade` step is replaced by a local
`npm-check-updates` dev dependency and `npm run tailwind:check`. The command checks
only Tailwind, its PostCSS plugin and typography plugin for compatible minor
updates. It completed successfully: all three already matched current minor
versions. It is deliberately read-only; it does not migrate CSS or silently
rewrite dependencies. For an intentional version update, run the same command
with `-- --upgrade`, review package changes, install, and run validation. A future
major Tailwind migration is a separate task, not implied by this check.

## Validation and remaining scope

- 148 tests in eight relevant suites passed.
- New assignment module: 100% focused statements/branches/functions/lines.
- Application/test TypeScript and changed-file ESLint passed.
- Separate `showInMenu` controls and an explicit “more” navigation affordance are
  **not implemented**. `isActive` is not a substitute for menu-only visibility.
  Those require an agreed storage/admin treatment and independent filtering that
  does not hide valid product-listing categories.
- This phase does not prove the column layout on real browsers/RTL/mobile devices.
- Existing globally bounded latest-product lookup (72 candidates, up to four per
  category) is unchanged; guaranteeing the latest four for every leaf is still a
  separate query improvement.
- No schema change, migration, deployment, automatic production data cleanup,
  commit or new pull request was performed.

Full repository lint was started but stopped after exceeding the targeted
validation time budget; it is not reported as passed. PR170's historical CI run
`50000134439` has completed successfully; that result does not cover these new
changes. A fresh full coverage/CI run remains required before merge.

## Next phase: independent menu settings and explicit expansion

Added owner-only `/admin/settings/category-menu` and
`PUT /api/admin/settings/category-menu`. Settings use the existing AppSetting
key `storefront-category-menu` with strict `{ categoryId, showInMenu, sortOrder }`
entries; no schema or production SQL changes. Only overrides are saved; resetting
requires Save and stores `[]`. Saved actor and timestamp metadata follow the
existing settings convention. Unknown ids, duplicate ids, malformed JSON, extra
properties, invalid booleans and invalid sort orders are rejected. Mutation
permissions are checked server-side. Persisted settings for inactive categories
are allowed but do not reactivate them.

The editor displays category paths at all levels, not a flat ambiguous label.
It refuses editing when the complete category set exceeds 500, displaying an
explicit limit rather than silently truncating and overwriting unseen entries.
The administration reader refuses malformed active settings; navigation falls
back to normal category order if settings cannot be read. This favors navigation
availability; menu visibility is **not** an access-control/privacy boundary.

Settings apply only after the existing storefront tree is built, immediately
before passing it to desktop/mobile navigation. Hiding a parent prunes its menu
branch without promoting children to roots. Counts, category activity, homepage
shortcuts/grid, and product listing eligibility are unchanged. Order overrides
are sibling-local and retain original tie ordering. A root menu's first nine
entries are shown initially, with accessible “more / less” buttons exposing all
remaining roots in desktop and mobile; the tenth item is no longer unreachable.
Nested mobile expansion and stable id links are preserved.

Validation for this phase:

- 42 tests / seven targeted suites passed, including permissions, invalid input,
  saves/reset, failure/retry, refreshed form props, size limits, menu-only hiding,
  listing-filter regressions, and desktop/mobile access to roots 10 and 11.
- Five new production modules (schema/tree transformation, reader, route, page,
  form): 100% focused statements/branches/functions/lines coverage.
- Application and test TypeScript, changed-file ESLint and diff check passed.
- `npm run tailwind:check` passed; no package update required.
- PR171 CI run `50015492656` remained in progress at the final check; no success
  is claimed for that historical run or for full CI on these changes.

Real local AppSetting roundtrip/browser save-reload, visual RTL/mobile acceptance,
production build and full repository coverage/lint remain gates for this phase;
unit Prisma doubles are not evidence of those. The existing 72-candidate latest
product preview query is unchanged. No live-store writes, deployment, commit,
or pull request was performed.

## Follow-up: real local menu persistence and browser acceptance

Built this revision successfully with `npm run build -- --webpack` against a
throwaway PGlite PostgreSQL socket and PrismaPg. Google font CSS/files were
supplied locally because this environment restricts outbound hosts. Exercised
the optimized app using `next start` and headless Chromium at 1280x900 and
375x812. Next warned that standalone packaging should use its generated server;
this test did not validate that entrypoint or the default Turbopack build.

Fixture setup used local-only owner/staff accounts with signed test JWTs and an
electronics → mobile → Samsung hierarchy. Samsung A15 was linked at Samsung;
additional populated roots made navigation expansion testable. No real login,
OTP, payment or live-store writes were performed.

Actual HTTP, browser and database checks passed (no mocked API responses):

- Anonymous PUT 401, non-owner PUT 403, unknown category PUT 400.
- Owner form saved hiding electronics plus promoting root 11. AppSetting held
  exactly those two overrides and recorded `updatedBy=local-owner`.
- Success confirmation survived refresh; hidden state survived full reload.
- Desktop and mobile initially displayed nine roots; “more” exposed all eleven
  remaining visible roots, with root 11 promoted first. Electronics was absent
  from those menus, but its separate homepage category/grid remained available.
- `/products?category=electronics` still rendered Samsung A15 while the branch
  was hidden from menus, confirming menu-only visibility rather than activity.
- Reset alone did not write; Save stored `[]`, restored electronics as the first
  root, and restored the mobile/Samsung links in the desktop branch preview.
- Mobile editor and storefront had no document horizontal overflow. After
  awaiting drawer animations, its bounds were x=52.5, width=322.5 in a 375px
  viewport. Screenshots were inspected; no uncaught browser page errors were
  recorded in the successful optimized-build run.

Ignored evidence: `artifacts/menu-acceptance/report.json`, editor desktop/mobile,
menu desktop/mobile and restored-tree PNGs. Local harness lives under ignored
`node_modules/.cache/menu-acceptance`.

Preliminary development-server attempts were unstable: menu interactions did
not complete, repeated homepage GETs were observed and the dev process exited.
The cause is not established; this is not counted as a successful dev acceptance
or claimed fixed by the production run. Optimized-build acceptance subsequently
passed. An initial mobile screenshot captured an animation in progress; final
bounds/screenshot were taken after animations settled.

Full repository coverage/lint, physical devices, staging/CDN/multi-instance
behavior and real session issuance remain separate gates. This phase changed
only documentation; no new commit, PR, deployment or production data writes
were performed.

Final remote status check: PR172 CI run `50024349391` completed successfully.
This is the CI result for the merged implementation, not a new run for this
documentation-only follow-up.

## Next phase: independent leaf product previews

Replaced the globally newest 72-product candidate window in the storefront
layout. `getCategoryPreviewProducts` now uses one parameterized PostgreSQL
`unnest(...::text[])` + lateral query with a separate `LIMIT 4` for each requested
leaf root. Only PUBLISHED/available products qualify; ordering is newest first
with product id as a deterministic tie-break. A category with older products is
no longer starved by another category's 100 newer products. Result size is at
most four times the number of requested leaf ids; this is not a production query
performance benchmark.

Menu settings and active category-tree resolution run before selecting preview
ids, so hidden roots and real catalog branches do not request previews. Hiding
all children in menu settings does not turn a parent into a genuine catalog
leaf. Only root leaves need product previews: non-leaf root previews still show
second/third-level category links. No per-category network query loop or schema
change was added, and an unavailable preview read still leaves navigation usable.

Validation:

- 54 tests across six suites passed. Production SQL was executed in PGlite with
  100 newer busy-category products, two older quiet-category products, drafts,
  unavailable products, an empty category, duplicate requested ids and timestamp
  ties. Each leaf retained its own correct newest-first result set.
- Actual `PrismaPg` + disposable socket roundtrip returned Samsung A15 for two
  requested category ids, verifying array binding through the real driver.
- New preview loader: 100% focused statements/branches/functions/lines coverage.
- Application/test TypeScript, changed-file ESLint and Tailwind package check
  passed. Full repository checks, a new build and browser acceptance of the
  changed loader remain separate gates.
- The navigation test's matchMedia fixture now overrides read-only matches/media
  properties with descriptors rather than assigning to getter-only properties;
  the test initially failed in the installed jsdom environment, then passed
  without changing application behavior or assertions.

No live-store writes, data migration, deployment, new commit or PR was performed.
The previous menu browser/database acceptance report above is retained, but
predates this loader change and is not claimed as a new browser run for it.
