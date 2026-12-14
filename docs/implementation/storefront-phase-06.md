# Phase 6 — cart/checkout interaction guards

## Bounded implementation

- Empty or refreshing carts render a native disabled receipt button, not an
  anchor whose `disabled` attribute cannot stop navigation. Ready populated
  carts retain the existing member checkout / guest login destinations.
- Cart skeletons expose busy state and a translated screen-reader status.
- Checkout loading exposes status/busy semantics. Signed-out checkout preserves
  `/checkout` as the login return destination.
- Existing design-system components, Persian RTL, Baloo, pricing, payment,
  reservation, order, coupon and database logic are unchanged.

This is a bounded phase-6 implementation, **not completed phase acceptance**.
Cart mutation response handling and address recovery remain follow-up work.

## Verification (2026-12-04)

- Removed the five unnecessary profile-form assertions identified in PR #149
  CI annotations. This is the actual preceding CI failure, not an inferred
  environment failure. No lint rule or typecheck setting was weakened.
- Changed TypeScript/TSX files: no-cache ESLint passes, zero warnings.
- Targeted Vitest: **123 tests / 5 files pass**, covering storefront forms,
  cart UI, cart receipt, checkout and payment-lifecycle SQL invariants.
- Scoped coverage: **100% lines, statements, branches and functions** for
  cart receipt, cart grid and checkout page. Not repository-wide coverage.
- Full repository lint: **fails, 37 errors / zero warnings** in other files,
  including unresolved generated-Prisma-type diagnostics and assertions in
  unrelated admin/UI tests. These are not dismissed as all environmental;
  reassess with generated types in CI before changing unrelated assertions.
- Prisma generation fails downloading the schema engine (TLS/network).
  Application and test typechecks emit missing generated Prisma imports and
  cascading diagnostics; neither is a pass. No TLS bypass was used.
- `git diff --check` passes. Current-branch CI/build/e2e and browser/staging
  acceptance have not been run. Unit suites emit existing React act warnings.

Reproduce focused tests:

```sh
npx vitest run tests/unit/forms/storefront-forms.test.tsx tests/unit/ui/cart-ui.test.tsx tests/unit/pages/cart-receipt.test.tsx tests/unit/pages/checkout-page.test.tsx tests/unit/scripts/payment-lifecycle-sql.test.ts
```

## Remaining acceptance / rollback

Review empty/populated/refreshing cart for guests and members in a real browser,
keyboard and screen reader, RTL and mobile widths. Verify login return flow,
address errors/retry, totals and session transitions. Stage gateway refusal,
ambiguous verification, duplicate callbacks, expiry/concurrency and reservation
restoration under the release runbook before financial signoff. SQL unit tests
are not production database or gateway integration proof.

Require green current-commit CI with generated Prisma types. No production
transactions, schema changes, deployment or financial audit are implied.
Rollback by reverting these UI/test changes; no data migration is required.
