# Phase 3 — product cards and listing reliability

Status: bounded implementation and targeted regressions complete; **phase-wide
acceptance remains open**. This pass does not claim a complete listing redesign
or solve variant-aware database sorting/shared wishlist state.

## Scope and findings

Read AGENTS.md, installed Next server/client-component guide, shared ProductCard,
WishlistHeart, listing page/options, facet query helpers and their existing tests.
Reuse existing cards, PriceTag, Radix controls, City-independent listing state,
Persian RTL, Baloo Bhaijaan 2 and tokens. No new packages, schema, SQL, pricing
resolver, payment, cart, stock mutation or environment variable changes.

1. **Zero-stock card:** ProductCard previously displayed a price, discount badge
   and fast-delivery tag whenever isAvailable was true, even if resolved stock
   was zero. It now requires both availability and positive stock before those
   purchase signals are shown. Otherwise it shows ناموجود. Low-stock messaging
   still uses the actual positive count, never a fabricated scarcity value.
   The existing sale resolver and database availability filter are unchanged.
2. **Identifiable wishlist controls:** ProductCard passes its title into the
   existing heart. Accessible toggle names now distinguish different products
   in a rail. Direct callers may omit the title and retain previous labels.
   Existing per-heart write serialization, rollback, localized error and cleanup
   behavior remains. This is not a shared wishlist store/cache implementation.
3. **Category navigation:** changing or clearing category now drops previous
   category-specific attr.*, min_*, max_*, expanded facets and page parameters.
   Search, brand, sort, availability and unrelated keys remain. The helper copies
   URLSearchParams, preserving the original and repeated unrelated values.
4. **Clear search:** previously removed active numeric ranges as an unintended
   side effect. The clear-search link now keeps ranges, brand, category,
   availability, sort and attribute selections while clearing q and going to page 1.
5. **Filter controls:** explicit accessible sort/category labels and truncated
   category/brand trigger text for long titles. Existing keyboard-capable UI
   primitives, URL navigation and server-rendered mobile details/sidebar retained.

## Changed paths

- `src/components/product/product-card.tsx`
- `src/components/product/wishlist-heart.tsx`
- `src/app/(store)/(routes)/products/page.tsx`
- `src/app/(store)/(routes)/products/components/options.tsx`
- `src/lib/category-navigation.ts`
- `src/message/fa.json`
- `tests/unit/digikala/listing-card-states.test.tsx`
- `tests/unit/lib/category-navigation.test.ts`
- `tests/unit/pages/products-search.test.tsx`
- `tests/unit/ui/hooks-and-filters.test.tsx`
- Implementation status docs and this file.

## Verification

```sh
npx vitest run tests/unit/pages/products*.test.tsx tests/unit/ui/{hooks-and-filters,gaps-o}.test.tsx tests/unit/digikala/{listing-card-states,home-components,storefront-accessibility,wishlist-races,product-components}.test.tsx tests/unit/lib/category-navigation.test.ts --coverage --coverage.include=src/lib/category-navigation.ts '--coverage.include=src/app/\(store\)/\(routes\)/products/{page,components/options}.tsx' '--coverage.include=src/components/product/{product-card,wishlist-heart}.tsx'
npx eslint 'src/app/(store)/(routes)/products/page.tsx' 'src/app/(store)/(routes)/products/components/options.tsx' src/lib/category-navigation.ts src/components/product/{product-card,wishlist-heart}.tsx tests/unit/lib/category-navigation.test.ts tests/unit/digikala/listing-card-states.test.tsx tests/unit/pages/products-search.test.tsx tests/unit/ui/hooks-and-filters.test.tsx --no-cache --max-warnings 0
npm run lint
npm run db:generate
npm run typecheck
git diff --check
```

Stable final targeted run: **150 tests / 11 files passed**. All **five changed
runtime files have 100% lines, branches, statements and functions**. This is
scoped coverage, not a complete repository coverage run. Thresholds and
exclusions unchanged. Tests include empty and populated card states, guest/member
heart interactions and aborts, category URL cleanup, non-mutating helper behavior,
search range preservation, pagination and existing filter controls.

Changed-file ESLint with --no-cache passed with zero warnings after fixing an
initial nested-template lint error. Diff check passed. No source/test edits
followed the stable final test run.

Prisma generation failed on TLS/network access to binaries.prisma.sh; application
typecheck reports missing generated client and downstream errors. The command
chain timed out after generation while typecheck was running; its diagnostics
completed later and are not a pass. No generated stub, TLS bypass or weaker type
settings used. Full lint outcome is recorded below when available. New-patch
build, test typecheck, full coverage, e2e and browser acceptance are not claimed.

## Explicit remaining work

- **Wishlist duplication:** multiple cards for one product can still issue
  separate GETs and hold different local states. Per-card write guarding is not
  cross-card/cross-tab deduplication. A shared solution needs authenticated
  account-identity boundaries, logout isolation, authoritative refresh and
  cross-consumer failure tests; no module-global personalized cache is added.
- **Variant price sorting:** listing database sorting still uses base price,
  while cards resolve variant prices. This patch does not claim global order by
  displayed final variant price. Do not attempt to sort only one fetched page
  and call that a correct paginated catalogue. A correct solution requires a
  separately tested server query/index design and whole-result pagination proof.
- The isAvailable listing filter retains its existing semantics and can return
  a zero-stock product, now honestly labeled unavailable on the card. Changing
  catalogue eligibility/counts is distinct from fixing display signals.
- Category switches deliberately reset all numeric/attribute selections. Other
  filter controls keep their previous URL behavior; simultaneous changes from
  separate controls are not coordinated by a new shared transition manager.
- No real keyboard, screen-reader, responsive image request or performance
  baseline has been measured. Existing shared resolver policy is not redefined.

## Browser/staging acceptance and release

Follow `docs/release-runbook.md`, with no DB DDL. Obtain clean current-commit CI
(generated client, full lint/types/build/full coverage/e2e) before staging signoff.
Record exact SHA and test catalogue privately. No deployment or production env
change is performed by this pass.

At 360/390/768/1024/1440px, keyboard/touch, 200% zoom and reduced motion:

- Review two-column mobile cards and desktop grid: no overflow, readable long
  titles/brands/prices, consistent image slots, visible focus and no nested
  interactive heart/link. Confirm correct actual responsive image sizes.
- Test available positive stock, stock 1/5/6, zero stock, unavailable flag,
  missing images/brand, rating zero/nonzero, variant override and inherited
  prices. No discount/delivery promise or low-stock claim on unavailable cards.
- Inspect individual heart accessible names for two different products. Test
  slow/failing reads and writes, retry, guest login, Escape/focus, navigation and
  logout. Explicitly record the known duplicate-card state limitation.
- Combine search/category/brand/availability/attribute/numeric filters. Page
  forward, change category, clear category, clear search, use browser Back and
  Forward, and reload/deep-link. Category switches clear scoped facets; clearing
  only search retains ranges. Global selections and repeated URL values persist
  as documented; selected labels match the server result.
- Verify empty results, invalid ranges, unavailable catalogue and first/last
  pagination states. Filter sheet is keyboard-operable on mobile and sidebar
  clears the sticky header on desktop. Long trigger names do not force overflow.
- Review full-catalogue sorting semantics against variant fixtures; do not sign
  off final variant-price ordering based on this patch.
- Capture representative network/DB traces before claiming performance changes;
  no speedup, Lighthouse score or field p75 is asserted.

Rollback: revert these runtime/translation files or redeploy the previous
known-good version. No database/data rollback required. Retain test evidence.

## Final lint outcome

Full lint exited 1 with **54 reported errors**. It ran across the intermediate
heart-label edit and included WishlistHeart diagnostics; those do not reproduce
in the final changed-file --no-cache lint, which passed after the label refactor.
Other diagnostics include type-aware errors in files depending on the absent
Prisma client. A clean stable-source full CI run is still required; no full-lint
pass or claim that every diagnostic is resolved is made. No rules were disabled.
The stable targeted test/coverage rerun occurred after the final source edit.
No commit, push, PR, deployment, production configuration or data change was
performed in this pass.
