# Phase 2 increment — category discovery

Status: implemented, targeted tests passed; full acceptance pending.

## Audit and changed files

Category already has image, isActive and sortOrder. The homepage ignored them,
used a hardcoded color cycle and called categories “most visited” without any
visit-based ranking. Reuse existing admin fields instead of a nested product
query or invented category artwork. Read the installed Next Image guide.

- `src/app/(store)/(routes)/page.tsx`: select category image, restrict to active
  categories with published available products, order by admin sortOrder then
  title. This also makes category-derived shortcuts follow the same order.
  Keep the 12-category bound and existing filtered visible-product counts.
- `src/types/home.ts`: optional nullable CategoryTile.image for compatibility.
- `src/components/home/category-grid.tsx`: real category artwork with lazy Next
  Image and reserved 64/80px circles; monogram fallback without extra downloads.
  Three mobile, four small-screen and six desktop columns, existing card and
  secondary/primary tokens instead of an arbitrary six-color palette. Hover
  translation is restricted to motion-safe. Decorative art does not duplicate
  category announcements; link labels include title and Persian product count.
- `src/message/fa.json`: neutral “خرید بر اساس دسته‌بندی” heading instead of
  an unsupported popularity claim.
- `tests/unit/digikala/category-discovery.test.tsx`: real art, fallback, counts,
  accessible names, lazy loading/sizes, empty-state tests.
- `tests/unit/pages/storefront-homepage.test.tsx`: assert category image mapping,
  active/order/select query contract and truthful heading.
- This document.

No schema, SQL, dependency, payment, pricing, inventory, font or global RTL
change. No extra relation query added. No measured popularity/performance claim.

## Executed commands

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx vitest run tests/unit/digikala/category-discovery.test.tsx tests/unit/digikala/home-components.test.tsx tests/unit/pages/storefront-homepage.test.tsx --coverage --coverage.include=src/components/home/category-grid.tsx
npx eslint src/components/home/category-grid.tsx src/types/home.ts 'src/app/(store)/(routes)/page.tsx' tests/unit/digikala/category-discovery.test.tsx tests/unit/pages/storefront-homepage.test.tsx --max-warnings 0
npm run db:generate
npm run typecheck
npm run build
git diff --check
```

Results: **19 tests passed / 3 files**; category-grid scoped coverage is 100%
statements/branches/functions/lines. Changed-file lint passed with zero warnings;
diff check passed. Initial test exposed concatenated accessible text from inline
spans; explicit title/count link labels fixed it. Prisma is mocked in page tests:
these assert query shape, not database integration.

Prisma generation failed downloading its engine from binaries.prisma.sh over
TLS/network. Typecheck and build failed with missing generated Prisma client and
downstream errors. Neither gate is accepted. Full local lint and repository-wide
coverage were not rerun; thresholds/exclusions are unchanged.

At final inspection PR #142 had passing lint, both unit jobs and Vercel preview;
quality remained pending. That is prior-commit evidence, not validation of this
new patch. No browser screenshot, visual review, screen-reader session, staging
or performance metric collected. Phase 2 is not declared complete.

## Release, review and rollback

Follow `docs/release-runbook.md` and obtain green CI for this branch. No database
operation is needed. Stage active/inactive categories, with/without images and
long Persian titles; verify configured order and shortcut order after admin
save/cache revalidation. At 360/390/768/1024/1440px inspect overflow, 3/4/6-column
layout, readable labels/counts, keyboard focus and image crop/fit. Confirm no
layout shift from thumbnails and lazy image requests in browser tools. Check
real screen-reader names and reduced-motion hover behavior. Capture a baseline
before claiming any Lighthouse/LCP/CLS/INP improvement.

Security inspection: uses existing category media field and Next configured
image hosts; no new endpoint, upload policy or user-data logging. Real-browser
visual/security deployment review remains pending.

Rollback: revert the listed files or redeploy the previous known-good release.
Stored category artwork/order remain intact; no data rollback is required.
