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

## Follow-up — cart mutation failure recovery

PR #150 subsequently passed lint, quality, server/client unit jobs, e2e and
Vercel. Those results validate that PR, not this follow-up.

Cart item requests now check HTTP success before using product/cart JSON.
Product lookup failures propagate to the shared error handler instead of adding
an undefined product snapshot. Network, HTTP, JSON and storage failures expose
a translated inline alert; quantity controls unlock for manual retry and clear
the alert when retry starts. The loading control has an accessible name. Raw
caught errors are no longer printed by this component. No automatic mutation
retry or payment/inventory/reservation changes were introduced.

Evidence:

- 114 tests / 4 files pass (cart UI, receipt, checkout, payment SQL invariants).
- All four suites importing cart Item pass: 76 tests, with **100% all four
  coverage metrics for item.tsx**. These runs overlap; do not add their counts.
- Legacy error tests now assert the visible alert rather than console output.
  HTTP failure/retry tests cover both member cart and guest product requests.
- No-cache lint passes for item.tsx, cart-ui, gaps-a and gaps-d. Modified
  final-gaps still reports two pre-existing unrelated admin-form assertions
  in this environment; they were not removed based on unresolved Prisma types.
- Final full local lint fails: **38 errors, zero warnings**, including missing
  generated-type fallout, unrelated assertions and other existing diagnostics.
  The new void-callback lint error found during this pass was fixed.
- Application typecheck fails with missing generated Prisma client and cascading
  diagnostics. Dependencies were installed without generation scripts; the
  previously recorded schema-engine download restriction is unresolved.
- An initial cart-ui-only coverage run failed the unchanged 100% thresholds;
  the final four-importer run above covers the missing paths. No exclusions or
  thresholds were changed. `git diff --check` passes.

Still pending: success-payload runtime schema validation, cross-line mutation
coordination, checkout address recovery, current-follow-up CI and real-browser /
staging acceptance. A successful mutation followed by a storage error is not
rolled back on the server; the alert does not claim it was. Rollback remains a
code-only revert. No commit, PR or deployment was performed for this follow-up.

## Follow-up — checkout address-load recovery

PR #151 subsequently passed lint, quality, both unit jobs, e2e and Vercel.
These checks validate that PR, not the uncommitted address-recovery follow-up.

- Address lookup errors are separate from payment/order notices and appear by
  the address section with a translated manual retry button.
- A failed lookup no longer claims the customer has no saved addresses.
- Retry uses the existing busy checkout state and cancellation guard, then
  preselects the first returned address through the existing selection path.
- Retrying clears only the address-load error, not pending-payment warnings.
  It does not call order/payment endpoints or change idempotency/reservations.
- Existing empty-address and add-address UI, RTL, font and design-system
  components are retained. This is not full phase-6 acceptance.

Verification:

- Final regressions: **115 tests / 3 files pass** (checkout, cart UI and payment
  lifecycle SQL invariants).
- Checkout-only run: **78 tests pass**, **100% statements/branches/functions/lines**
  for checkout page. Counts overlap the regression run; do not add them.
- Changed-file no-cache ESLint passes with zero warnings; diff check passes.
- Full local lint fails with **37 errors / zero warnings** in other files,
  including unresolved Prisma-type fallout and unrelated assertion diagnostics.
  No lint rule or type setting was weakened. Initial new test/lint issues were
  corrected before the final focused runs.
- Application typecheck exits 2 with missing generated Prisma imports and
  cascading diagnostics. Dependencies were installed with scripts disabled;
  generation remains unresolved, and no typecheck/build pass is claimed.
- Current-follow-up CI, browser/keyboard/screen-reader and staging acceptance
  remain pending. Existing React act warnings are not browser evidence.

Remaining work includes runtime payload validation, session-transition cleanup,
cross-line cart coordination and the staging financial gates above. Retry does
not claim to repair authentication failures; expired sessions may require login.
Rollback is a code-only revert, without schema or data operations. No commit,
new PR or deployment was performed for this follow-up.
