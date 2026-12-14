# Phase 2 — homepage completion pass

Status: code and targeted regressions implemented; **not final browser,
performance or deployment acceptance**. This document supplements the earlier
phase-2 audit and supersedes its candidate-discovery/banner-allocation notes.

## Scope and prior work retained

Persian RTL, Baloo Bhaijaan 2 and existing home components/tokens remain.
Previous work already supplies the hero's pause/reduced-motion controls, safe
admin destinations, browser-selected mobile artwork, category artwork and
admin ordering, real prices/currency, single h1 and truthful no-deadline behavior.
No new campaign system, schema, dependency, financial mutation or invented
performance/popularity/delivery claims have been added.

Read AGENTS.md and installed Next server/client and Image guidance before edits.

## Findings closed in this pass

### Variant-aware discount discovery

The old homepage query required Product.discount > 0 before resolving variants.
This omitted an item with a zero base discount and a positive variant discount.
It could also render undiscounted cards when variants overrode a positive base
discount to zero. The old twelve-row cutoff occurred before sale resolution.

The new query retains PUBLISHED and product availability, then accepts either a
positive base discount or a positive discount on an available stocked variant.
It reads **at most 48 candidates**, newest first with id tie-break, including the
existing variant card slice. `selectHomeDiscounts` then:

1. Uses the same `toProductSummary` result as cards, not a separate pricing rule.
2. Rejects unavailable, zero-stock, zero-price and zero-discount resolved rows.
3. Ranks by resolved discount / resolved price, stable on ties.
4. Keeps at most twelve cards. Six offer tiles are built from that selection.

Ratings ids are deduplicated, and sold-count aggregation only receives selected
discounted product ids. This changes discovery/display only: no checkout, stock
reservation, product mapper or shared pricing resolver change.

**Limits:** this is a bounded recent candidate pool, not a global best-discount
query. Sparse matches/overrides can leave fewer than twelve cards. It deliberately
does not scan or paginate the whole catalogue. Cheapest-variant selection remains
owned by the shared card resolver; this does not establish a new policy for which
individual variant price to advertise or alter zero-stock variant pricing.

### Nonduplicated admin banners

The previous homepage put every selected banner in the hero and repeated the
first four in the promo grid. With no placement field in the existing model,
this pass defines a deterministic no-schema placement policy:

- Query the first seven active banners in existing admin sort order/newest tie.
- First three belong to the hero; the next four belong to the promo grid.
- With three or fewer, there is no promo grid. Empty banners retain the fallback
  hero. Admin order controls the boundary; no extra location UI is fabricated.
- Promo links have explicit accessible labels, avoiding the repeated accessible
  name produced by image alt plus overlaid text.

The seven-banner regression asserts each campaign link appears exactly once and
belongs to the intended region. Existing mobile image, safe-link and motion
components remain unchanged. Real crop/currentSrc/priority still need browser
inspection on the deployed commit.

### Honest navigation

Amazing offers now links to the on-page discounted selection, labeled
«گزیده تخفیف‌ها», rather than pretending a cheapest-first general catalogue is a
complete discounted collection. The larger discount rail's action is labeled
«مشاهده فروشگاه» via the existing browseShop translation and opens /products.
The fragment target has a sticky-header scroll offset.

## Changed paths

- `src/app/(store)/(routes)/page.tsx`
- `src/lib/home-discounts.ts`
- `src/components/home/promo-banner-grid.tsx`
- `src/message/fa.json`
- `tests/unit/lib/home-discounts.test.ts`
- `tests/unit/pages/storefront-homepage.test.tsx`
- `tests/unit/pages/routes.test.tsx`
- Implementation status documentation and this file.

## Verification

```sh
npx vitest run tests/unit/lib/home-discounts.test.ts tests/unit/pages/{routes,storefront-homepage}.test.tsx tests/unit/digikala/{home-components,hero-motion,category-discovery}.test.tsx --coverage --coverage.include=src/lib/home-discounts.ts '--coverage.include=src/app/\(store\)/\(routes\)/page.tsx' --coverage.include=src/components/home/promo-banner-grid.tsx
npx eslint 'src/app/(store)/(routes)/page.tsx' src/components/home/promo-banner-grid.tsx src/lib/home-discounts.ts tests/unit/lib/home-discounts.test.ts tests/unit/pages/{routes,storefront-homepage}.test.tsx --max-warnings 0
npm run lint
npm run db:generate
npm run typecheck
npm run typecheck:tests
npm run build
git diff --check
```

**65 tests / 6 files passed; all three changed executable files have 100%
statements, branches, functions and lines.** This is scoped coverage, not a new
full-suite result. Changed-file ESLint passed with zero warnings; diff check
passed. Coverage thresholds/exclusions were not changed. Initial tests identified
an old query-cap assertion and duplicate promo accessible name, both fixed.

Prisma generation failed on TLS/network access to binaries.prisma.sh; application
and test typechecks failed with the missing generated client and downstream
errors. Full lint/build outcomes are recorded in the final appendix when
available; neither is inferred from targeted lint or tests. No new-commit CI or
real browser/e2e success is claimed.

## Performance/security and data gates

There are still six parallel base queries and two existing aggregate helper
calls; no per-card query has been added. However candidate hydration grows from
12 to 48 and the banner cap from 5 to 7: **this is a bounded cost increase, not a
measured performance improvement**. Profile representative catalogue sizes,
variant counts, relation-query cost and payload on staging before rollout.
Product query count alone does not prove SQL statement count or latency.

Publication and availability guards remain. Admin URLs retain the existing safe
resolver. No shared cache of personalized data, credentials, new env variable,
DB/SQL write or new third-party service is introduced.

Retained sold-count reporting still excludes unpaid/cancelled/refunding/refunded
orders using the existing aggregate. Returned-order and partial-return reporting
semantics were not changed or financially certified in this UI increment.
No synthetic campaign deadline: countdown stays absent without real data. A
campaign system, if required, needs separately agreed administrative semantics.

## Acceptance required to close phase 2

1. Green CI on the new commit: generated client, clean full lint, app/test types,
   build, complete coverage and e2e. Previous PR greens do not validate this patch.
2. Deploy approved staging per docs/release-runbook.md without database DDL.
   Record the exact SHA. No deployment was triggered in this local pass.
3. Browser matrix: 360/390/768/1024/1440px, RTL, keyboard/touch, reduced motion and
   200% zoom. No page overflow; visible focus; reachable carousel actions;
   no duplicated hero/promo campaign links; pause persists as designed.
4. Seed only isolated staging data with 0, 1, 3, 4 and 7 active banners; verify
   sort boundaries, inactive omission, one h1, fallback and mobile artwork. Check
   cropped text/art manually. Verify one eager/high-priority first hero asset and
   lazy lower-page artwork using network inspection, not DOM assertions alone.
5. Catalogue cases: empty; standard discount; variant-only discount; inherited
   discount; explicit zero override; zero stock; no available variants; zero
   price; ties; more than 48 candidates. Verify card/offer/PDP price consistency
   against the shared pricing policy and confirm bounded-discovery limits with
   the operator. Test new-arrival/category/brand/mag links and fragment action.
6. Check no fake timer, artificial sales, blanket policy promises or measured
   popularity labels. Review sales reporting with real staging order states.
7. Capture repeatable mobile Lighthouse/traces against the same catalogue and
   deployment conditions before/after. Record LCP, CLS, INP lab proxy, transferred
   bytes, image currentSrc, waterfall and DB latency. Field p75 needs actual field
   data; no score or speedup has been measured here.

Real browser/visual approval, staging catalogue/data review, performance baseline
and release signoff remain **open**. Do not mark all phase-2 acceptance complete
based on the scoped unit run or this implementation report.

Rollback: revert the listed runtime/translation files or redeploy the previous
known-good version. No data rollback, schema push or destructive operation needed.

## Final verification appendix

Broader stable-source run: **79 tests / 8 files passed**, including the offer
mapper and shared storefront accessibility regressions; all three changed
runtime files remain **100% in all four coverage metrics**. The executed command
also supplied a non-existent `tests/unit/digikala/lib.test.tsx` filter (the real
file has .ts extension); it selected no file, so no sales-lib test pass is claimed.
The eight selected files were home-discounts, amazing-offers, routes,
storefront-homepage, home-components, hero-motion, category-discovery and
storefront-accessibility. No runtime/test edits followed that run.

Final changed-file lint with --no-cache passed, zero warnings. Full lint exited
1 with **44 errors** in other files; no full-lint pass is claimed and no unrelated
rules/types were weakened. App and test typechecks exited 2. Build reported
module-not-found for the missing generated Prisma client; it is not passed.
Prisma generation's network/TLS failure is recorded above. No current-commit
remote CI, full-repository coverage, browser, performance or staging validation
was performed. Diff check passed. No commit/push, PR, deployment, environment
mutation, schema push or financial write was performed in this pass.
