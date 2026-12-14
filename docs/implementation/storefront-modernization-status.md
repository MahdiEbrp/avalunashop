# Storefront modernization — consolidated implementation and acceptance status

This branch extends category discovery with a batched, non-financial storefront
improvement pass. This is **not** a claim that all seven phases are accepted.
Existing Baloo Bhaijaan 2, Persian RTL and design tokens remain in place.

## Phase status

| Phase | Implemented/evidence available | Still required |
| --- | --- | --- |
| 1 — header/search/location | Previously merged: one sticky primary row, location in scrolling row, search limiter, deployment-aware IP handling and regressions. Publication/category visibility is aligned. The phase-1 follow-up adds mobile city access, compact header branding, portaled keyboard-accessible mobile search, stale-result guards and consistent no-store responses; see `storefront-phase-01-completion.md`. | Real deployment topology/Redis outage/spoof resistance and 71-request staging test; responsive browser acceptance. |
| 2 — home | Truthful campaign deadlines/sales display; admin banner links/mobile art/motion controls; this branch adds category artwork/order/visibility, neutral category/brand labels, currency-consistent offers, stable h1 and responsive shortcuts. PR #142's full CI, e2e and Vercel preview passed. The phase-2 completion pass adds bounded variant-aware discount discovery, resolved sale filtering/ranking and nonduplicated hero/promo allocation; see `storefront-phase-02-completion.md`. | Current-commit CI, actual visual signoff, real image request selection/crops, measured performance/query-cost baseline, staging data review and campaign data integration if wanted. |
| 3 — cards/listing | Existing shared ProductCard, price/rating/stock views and listing filters retained. Nested wishlist interaction and reduced-motion hover are fixed. Phase-3 follow-up adds zero-stock card truthfulness, product-specific wishlist labels, scoped category-filter cleanup and numeric-range preservation; see `storefront-phase-03.md`. | Full listing design acceptance, current-commit CI, real keyboard/mobile/filter/variant review, correct global variant-price sorting and shared wishlist request/state coordination. |
| 4 — PDP | Existing purchase/variant components preserved. RTL section-tab keyboard/reduced-motion navigation is present. Phase-4 follow-up adds existing variant-photo selection, accessible thumbnail navigation, clamped gallery counters, reduced-motion gallery controls, partial-batch scroll-spy state and zero-stock desktop/mobile CTA guards; see `storefront-phase-04.md`. | Current-commit CI, real Embla/swipe, scroll-spy geometry/focus/sticky buy-box/gallery review, all variant/empty-state visual acceptance and performance baseline. |
| 5 — profile/footer | Nested profile/menu interactions, decorative names and truthful footer policy links are fixed. Phase-5 follow-up adds the account entry/layout/desktop navigation, edit-profile loading/error/retry/session cleanup, nullable-contact name saves and footer ticket navigation; see `storefront-phase-05.md`. | New-commit CI (including prior PR #148 test-typecheck fixture fix), full account-route redesign/error/mobile/auth acceptance and browser review. Legal policy content still requires operator approval. |
| 6 — cart/checkout | Native disabled empty/loading cart CTA, accessible cart/checkout loading, preserved checkout login return, cart HTTP/network failure alerts with manual retry, and checkout address-load retry isolated from payment notices; 123 focused tests pass, 100% scoped coverage across receipt/grid/checkout. See `storefront-phase-06.md` for current lint/typecheck limitations. Financial logic unchanged. | Current-commit CI with generated types, browser/mobile/auth/address recovery acceptance, real staging payment/concurrency/retry/refund acceptance and independent audit before financial changes. |
| 7 — security/performance | Prior publication/trust/accessibility improvements plus malformed media-URL rejection, default-port enforcement, bounded optimizer source bodies and disabled redirects/local-IP/SVG optimization. 70 security/media/config/limiter tests and 45 uploader regressions pass; see `storefront-phase-07.md`. | Current-commit CI, existing-image size/redirect compatibility, actual optimizer network checks, distributed limiter/ingress verification, security review, Lighthouse/traces and field p75 targets. No measured performance improvement or final signoff claimed. |

## Batched changes beyond category discovery

- `src/app/(store)/layout.tsx`: publication and active-category query filters,
  visible-product counts, admin order and skip-to-main target/focusability. The
  former preview query filtered only isAvailable and could select draft titles.
- `src/app/(store)/(routes)/page.tsx`: one h1 even when admin hero banners exist.
- `src/app/(store)/(routes)/profile/components/switcher.tsx`: Radix asChild
  composition, eliminating nested trigger buttons and wrapping menu items.
- `src/components/product/product-card.tsx`: wishlist button is a positioned
  sibling of the image link, not a button inside an anchor; real stock/pricing
  behavior unchanged. Motion-safe hover scaling.
- `src/components/home/amazing-offers-section.tsx`: reuse PriceTag (Toman unit,
  shelf/final price) with the same input values and existing price resolver.
- `src/components/home/brand-strip.tsx`: decorative logo alt avoids announcing
  the same brand twice.
- `src/components/home/shortcut-icons.tsx`: wrap desktop shortcuts to avoid
  ten minimum-width items overflowing medium layouts; motion-safe hover.
- `src/components/home/mag-section.tsx`, `promo-banner-grid.tsx`: motion-safe
  decorative transforms.
- `src/lib/motion.ts` (new): current OS preference for interaction-time scroll
  behavior, covered for both settings.
- `src/components/layout/back-to-top-button.tsx`,
  `src/components/product/product-section-tabs.tsx`,
  `src/components/ui/carousel.tsx`, `src/components/home/hero-slider.tsx`:
  reduced-motion scrolling/manual navigation; tabs also support RTL arrows,
  Home/End and one tabbable active tab.
- `src/components/layout/footer.tsx`: neutral policy navigation links rather
  than unconditional originality/seven-day-return/fast-shipping/payment claims.
- `src/message/fa.json`: neutral brands title and informational SEO body without
  unsupported guarantees. Categories translation change documented separately.
- `.env.example`: TRUST_CLOUDFLARE_PROXY=false with direct-origin warning. This
  documents the existing limiter option; it does not verify deployment trust.
- `tests/unit/digikala/storefront-accessibility.test.tsx` (new),
  `tests/unit/lib/motion.test.tsx` (new): regression tests for the above UI
  structure, semantics and interaction preferences.
- `tests/unit/pages/routes.test.tsx`: publication/navigation query contract and
  skip-link/main-target tests.
- `tests/unit/digikala/hero-motion.test.tsx`: reduced-motion manual jump contract.
- `tests/unit/pages/storefront-homepage.test.tsx`: h1 and category integration.

Category-only changed paths, commands and acceptance details are in
`storefront-category-discovery.md`. No schema/SQL/dependency/financial mutation
or global font/RTL changes were made. No invented review, inventory, sale count,
countdown or generated marketing image was introduced.

## Initial financial audit — read only, not signoff

Inspected `src/app/api/orders/route.ts`,
`src/lib/payments/order-lifecycle.ts`,
`src/app/api/payments/tabapay/callback/route.ts`,
`src/app/api/payments/fake/callback/route.ts`,
`src/lib/providers/payment.ts`, `src/lib/providers/mode.ts`, and
`tests/unit/scripts/payment-lifecycle-sql.test.ts`.

Observed protections (code inspection, not a production proof): order creation
reserves inventory/coupons in a transaction, supports user/idempotency lookup
and reconciles uniqueness conflicts; lifecycle transitions use conditional
PendingPayment/isPaid and Processing payment updates inside transactions;
explicit gateway refusal releases reservations, while ambiguous verification
must remain pending; fake adapters have an explicit production prohibition.
No financial code was edited. The SQL invariant test deliberately transcribes
SQL into PGlite rather than importing a Prisma adapter: useful invariant evidence,
not proof that production constraints or provider integration are correct.

Before financial changes, stage with reviewed configuration and disposable test
orders; verify duplicate create/callback, late callback vs expiry, insufficient
stock, variant restoration, coupon rollback, amount conversion, ambiguous
provider failure, refunds, production fake rejection and actual database
uniqueness. Follow `docs/release-runbook.md`; do not run db push/reset or add
prisma/sql files as a shortcut. Production DDL and production financial test
transactions are not authorized by this implementation pass.

## Verification and remaining gates

Targeted pre-batch regressions: 127 tests passed / 5 files. Targeted new
accessibility/routes/motion/hero tests: 49 passed / 4 files. These runs overlap,
so their counts must not be added. Full tests/coverage and full lint are being
executed once for this batch; final results are recorded below when available.
Initial server-environment motion test could not redefine the setup's matchMedia;
it now runs as a jsdom .test.tsx. New targeted lint issues were corrected rather
than suppressed. Existing chart tests can emit jsdom zero-size warnings; these
are not browser layout measurements.

Commands:

```sh
npm run test:unit:coverage -- --maxWorkers=2
npm run lint
npm run db:generate
npm run typecheck
npm run typecheck:tests
# Also run changed-file ESLint and git diff --check before handoff.
```

Generation still failed on TLS/network access to binaries.prisma.sh;
application typecheck failed with missing generated Prisma client and cascading
errors. No application typecheck pass is claimed. Results for tests typecheck,
lint, coverage and final targeted regressions will be appended after execution.

## Release, deployment and rollback

Obtain green new-branch CI, typecheck/build and e2e; previous PR green checks do
not validate this patch. Deploy staging per release runbook, without database
DDL. Review 360/390/768/1024/1440px, long Persian text, keyboard skip/focus/tabs,
RTL ordering, authenticated/guest wishlist, empty/full catalogues, header/PDP
sticky offsets, account dropdown links and honest footer policy destinations.
Verify reduced-motion behavior and actual Embla interaction in a real browser.
No screenshot, real-browser performance score, field metric or final visual
acceptance has been produced in this sandbox.

Measure mobile Lighthouse and trace LCP/CLS/interaction costs against a recorded
baseline before claiming improvement. Targets remain goals (mobile 90,
LCP <=2.5s, CLS <=0.1, INP <=200ms and field p75), not achieved scores.

Rollback: revert this branch's code/doc changes or redeploy the previous
known-good release. No schema/data restore is required. Administrative category
images/order remain stored and untouched. No new PR, commit or deployment is
implied by the existence of this document.

## Final verification results (supersedes in-progress notes above)

The final stable-source run completed successfully:

```sh
npm run test:unit:coverage -- --maxWorkers=2 --coverage.reportOnFailure
```

- **286 test files passed; 4,954 tests passed; zero failures.**
- **100% repository coverage** with the unchanged committed coverage config:
  - lines: 13,081 / 13,081;
  - statements: 14,303 / 14,303;
  - functions: 3,357 / 3,357;
  - branches: 9,954 / 9,954.
- The flag reportOnFailure only requests diagnostic reporting; it changes no
  threshold or exclusion. No coverage-ignore directives added.
- This includes existing checkout/provider/order/refund tests and PGlite SQL
  invariant tests, not just UI tests. It still does not replace staging gateway
  or production database integration acceptance.
- Final focused regression command: 176 tests / 9 files passed:

```sh
npx vitest run tests/unit/digikala/storefront-accessibility.test.tsx tests/unit/digikala/category-discovery.test.tsx tests/unit/digikala/hero-motion.test.tsx tests/unit/digikala/home-components.test.tsx tests/unit/digikala/layout-components.test.tsx tests/unit/digikala/product-components.test.tsx tests/unit/lib/motion.test.tsx tests/unit/pages/routes.test.tsx tests/unit/pages/storefront-homepage.test.tsx
```

The earlier full run was started during edits, passed 4,953 tests and failed
one homepage heading assertion while its page/test changed. It was not accepted
as a pass. The focused rerun and the subsequent complete stable-source run above
both passed. No further runtime/test edits were made during the final full run.

Changed-file ESLint passed with **zero warnings** for all modified and new
TypeScript/TSX files. Reproduction without dropping paths containing whitespace:

```python
import subprocess
paths = subprocess.check_output(
    ['git', 'diff', '--name-only', '--', '*.ts', '*.tsx'], text=True
).splitlines() + subprocess.check_output(
    ['git', 'ls-files', '--others', '--exclude-standard', '--', '*.ts', '*.tsx'],
    text=True
).splitlines()
subprocess.run(['npx', 'eslint', *paths, '--max-warnings', '0'], check=True)
```

`git diff --check` passed. Full `npm run lint` exited **137 (Killed)** while
running alongside coverage/typechecking in this resource-limited sandbox; it
is not a full-lint pass. It was not retried in parallel or used to justify
unrelated lint fixes. CI must run the full gate with working generated types.

Generation failed with network/TLS access to binaries.prisma.sh. Both application
and test typechecks emitted missing generated Prisma module/type errors and
cascading diagnostics; neither is accepted. `npm run build` exited 1 with missing
Prisma client module. No dependency/config/type weakening was used to bypass
those blockers. Current-branch e2e/stress, live staging payment checks, browser
acceptance and performance measurements remain unexecuted. The complete prior
PR #142 checks were green, but do not replace a new branch build/deployment.

No claim of seven completed/accepted phases is made. The code implementation
and exhaustive unit coverage are ready for review; deployment/type/build,
real-browser review and the phase-specific staging/financial gates remain open.
