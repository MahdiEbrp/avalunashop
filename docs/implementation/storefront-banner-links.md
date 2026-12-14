# Phase 2 increment — honor admin banner destinations

Status: implemented and unit-tested; final new-patch CI/browser acceptance open.

## Audit and scope

The Banner model and admin form already contain `linkUrl`, and the Persian
placeholder advertises HTTPS or `/products`. The homepage selected neither the
field nor its value; both hero and promo tiles always used category/catalogue
links. Reuse this existing data, without adding a schema or campaign model.
Read bundled Next Link documentation before wiring the destinations.

Changes in this increment:
- `src/lib/banner-link.ts` (new): shared destination resolver. Accept a trimmed
  single-slash root-relative URL or an absolute HTTPS URL without credentials.
  Reject executable/unsupported schemes, protocol-relative links, backslashes,
  embedded ASCII controls/spaces, malformed HTTPS URLs and credentials. Unsafe,
  absent or legacy values fall back to the first category's encoded filter or
  `/products`. HTTPS URLs are normalized by URL. External HTTPS links remain
  allowed as the admin UI promises; this is not a domain reputation allowlist.
- `src/app/(store)/(routes)/page.tsx`: select existing Banner.linkUrl and apply
  the same resolver to hero and promotional tiles. No additional database call.
- `tests/unit/lib/banner-link.test.ts` (new): safe paths/queries/fragments,
  trimming, HTTPS and unsafe/missing-value fallback cases.
- `tests/unit/pages/storefront-homepage.test.tsx`: hero and promo links both
  honor a configured destination and discard an executable scheme.
- This document.

Earlier uncommitted hero motion changes remain on the same assigned branch;
see `storefront-hero-motion.md` for those source/test paths and behavior.
No dependencies, database writes, SQL, schema, payment, price, font or RTL changes.
No arbitrary banner art or fabricated merchandising data introduced.

## Commands and evidence

```sh
npx vitest run tests/unit/lib/banner-link.test.ts tests/unit/pages/storefront-homepage.test.tsx tests/unit/digikala/hero-motion.test.tsx tests/unit/digikala/home-components.test.tsx --coverage --coverage.include=src/lib/banner-link.ts --coverage.include=src/components/home/hero-slider.tsx
npx eslint src/lib/banner-link.ts 'src/app/(store)/(routes)/page.tsx' src/components/home/hero-slider.tsx tests/unit/lib/banner-link.test.ts tests/unit/pages/storefront-homepage.test.tsx tests/unit/digikala/hero-motion.test.tsx --max-warnings 0
git diff --check
```

**44 tests passed / 4 test files**. Both selected source files (hero slider and
banner resolver) have 100% statements/branches/functions/lines in this scoped
measurement; repository-wide coverage is not claimed. Changed-file ESLint
passed with zero warnings, and diff check passed. Initial lint style issues in
the new resolver/test were corrected without disabling rules.

Generation/typecheck/build were attempted earlier on this same branch during
the hero change: Prisma engine download failed on network/TLS access to
binaries.prisma.sh; missing generated Prisma types then blocked typecheck and
build. They were not rerun for this follow-on increment. Full local lint and
full coverage were not rerun; the new branch still requires CI. No live
browser, performance measurement or new deployment was performed.

The previous PR #141 is now fully green: quality (including full coverage and
application/test typechecks), lint, both unit jobs, e2e and Vercel preview passed.
That result concerns the prior commit only. The older hero document's statement
that previous e2e was pending reflects the earlier inspection, now superseded
by this result. No production runtime/visual acceptance is implied.

## Security, deployment and rollback

The resolver prevents executable URLs from reaching Next Link. It does not
fetch destinations, log user data, or change admin API validation/storage.
Existing unsafe stored values degrade to the old category/catalogue behavior
rather than breaking rendering. Encoded query values are retained untouched;
any destination route's own redirect validation remains its responsibility.

Follow `docs/release-runbook.md`. Obtain passing CI for this branch, then stage
and verify root-relative and HTTPS banner links on both hero/promo surfaces.
Check category/catalogue fallback, existing active/order behavior, keyboard
activation, browser back, RTL and mobile overflow at 360/390/768/1024/1440px.
Verify the hero motion acceptance matrix in its document. Check after cache
revalidation/admin save; review external destinations before publishing.
Visual, real-browser security/navigation review and performance acceptance are
pending. No Lighthouse/field score or completed phase 2 redesign is claimed.

Rollback: revert the listed files (and the hero files if rolling back the whole
branch), or redeploy the previous known-good version. No database rollback or
destructive operation required; stored banner destinations stay intact.
