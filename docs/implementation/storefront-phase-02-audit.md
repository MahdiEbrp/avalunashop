# Storefront phase 2 — homepage audit and truthful merchandising

Status: **incremental implementation; not full phase acceptance**.

## Baseline inspected

Read the homepage server component, home view models, hero, category grid,
offers section, offer mapper, sales aggregation, Product/Banner/OrderStatus
schema, existing component/page tests, and the bundled Next image guide.
No live performance baseline, browser audit or field metrics were available;
Lighthouse/LCP/CLS/INP targets are not measured or claimed here.

Phase 1 PR #138: GitHub reported the Vercel preview successful at this audit;
quality/lint/unit checks were still pending. A successful preview deployment is
not browser acceptance or proof of a successful production rollout. The gates
in `storefront-phase-01.md` remain open.

Findings and bounded fixes:

| Finding | Change |
| --- | --- |
| Every discount rail invented a campaign end at local midnight | Removed generated deadline. No timer or expiry caption without an explicit campaign date. |
| Product/Banner models have no campaign deadline | No new schema: leave countdown absent; existing component can accept a genuine deadline in a later campaign integration. |
| Category counts included drafts/unavailable products | Filter displayed relation counts to published, available products, matching category eligibility. |
| Homepage ignored Banner.isActive and sortOrder | Read active banners in admin sort order, then newest first. |
| New arrivals prioritized featured products over date | Read published available products newest first. |
| Sales display counted PendingPayment orders | Exclude unpaid orders from the existing read-only aggregate. No order/payment/stock mutation changed. |

Existing behavior retained: 60-second homepage revalidation, six parallel base
queries followed by two aggregate calls when IDs exist; product reads capped at
10/12, categories/brands at 12, banners at 5, articles at 4. No extra database
round trip added. These are code-inspection counts, not latency measurements.
Category ranking still uses total relation count, not traffic analytics; no
claim of measured popularity. A future redesign should resolve the popularity
label/ranking rather than fabricate analytics. Discount candidate selection
still uses product-level discount before variant resolution; audit this
separately before changing price discovery. Returned-order sales semantics also
remain a follow-up; this change specifically excludes unpaid reservations.

## Changed files

- `src/app/(store)/(routes)/page.tsx`: truthful deadlines, category counts, banner selection and arrival ordering.
- `src/components/home/amazing-offers-section.tsx`: opt-in countdown and expiry caption.
- `src/lib/sales.ts`: exclude PendingPayment from display sales aggregation.
- `tests/unit/pages/storefront-homepage.test.tsx`: query contracts, no homepage timer, updated stale legacy product URL expectation to current canonical URL.
- `tests/unit/digikala/home-components.test.tsx`: no deadline means no timer/caption; explicit deadline still renders timers.
- `tests/unit/digikala/lib.test.ts`: unpaid orders excluded by query contract.
- This audit and acceptance document.

## Executed commands

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx vitest run tests/unit/pages/storefront-homepage.test.tsx tests/unit/digikala/home-components.test.tsx tests/unit/digikala/lib.test.ts
npm run lint
npx eslint 'src/app/(store)/(routes)/page.tsx' src/components/home/amazing-offers-section.tsx src/lib/sales.ts tests/unit/digikala/home-components.test.tsx tests/unit/digikala/lib.test.ts tests/unit/pages/storefront-homepage.test.tsx --max-warnings 0
npm run db:generate
npm run typecheck
npm run build
git diff --check
```

Targeted tests: **33 passed / 3 files**. Tests mock Prisma: query assertions do
not prove deployed database results. Initial test run found an ambiguous new
link matcher and an existing legacy product URL assertion; both corrected.
Targeted ESLint: **passed, zero warnings**. Full lint exceeded the 120-second
command budget and its remaining process was stopped; no full-lint pass claimed.
Prisma generation failed with TLS/network access to binaries.prisma.sh.
Typecheck failed with missing generated Prisma client and cascading errors;
build failed with missing Prisma client module. These gates are **not passed**.
No dependency, schema, SQL, font, RTL, checkout or payment mutation changes.

## Remaining acceptance and release plan

1. Obtain successful Prisma generation, full lint, typecheck, build and full test/
   coverage gates in CI. Verify sales aggregation on staging with unpaid, paid,
   cancelled and refunded orders (no production financial writes for testing).
2. Follow `docs/release-runbook.md`; deploy staging without database DDL.
3. Check empty/full catalogues at 360/390/768/1024/1440px; timer/caption must be
   absent on the homepage while offers remain. Check no duplicate hero content,
   banner order and inactive exclusion after the revalidation window, navigation,
   keyboard interaction, sales labels and visible category counts.
4. Capture repeatable mobile Lighthouse and browser traces against the baseline,
   including LCP hero requests, layout shifts and horizontal overflow. No scores
   have been collected yet. Performance, visual/security deployment review,
   phase 1 topology tests and the larger phase 2 visual redesign remain pending.
5. Rollback: redeploy the previous known-good deployment or revert the files
   listed above. There is no database migration or data rollback.

Additional regression run:

```sh
npx vitest run tests/unit/pages/storefront-homepage.test.tsx tests/unit/digikala/home-components.test.tsx tests/unit/digikala/lib.test.ts tests/unit/digikala/header-contract.test.tsx tests/unit/digikala/api-suggest.test.ts tests/unit/lib/rate-limit.test.ts tests/unit/proxy.test.ts
```

Result: **111 passed / 7 files**, including phase 1 header, autocomplete,
rate-limiter and proxy regression tests. Final `git diff --check` passed.
