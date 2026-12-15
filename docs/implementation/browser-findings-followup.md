# Browser findings — missing routes and guest reviews

## Implemented on this branch

- Added `/about` and `/faq`, which existing footer links referenced without
  corresponding pages. Reused the policy-page shell, existing design tokens,
  Persian locale and RTL. Added neutral navigation/product guidance rather
  than invented company history, certifications, sales claims or dates.
- FAQ links to existing shipping/returns/contact/order destinations. About links
  to FAQ. Both routes have title/description metadata. Existing policy pages
  retain their update labels; informational pages omit an invented update date.
- Proxy now permits **only GET** on the exact product-review collection path
  for guests. POST/PUT/PATCH/DELETE and adjacent paths remain authenticated;
  forwarded identity headers are still stripped on public reads.
- Reviews GET verifies the product is PUBLISHED before reading reviews. Missing
  or draft products return 404 without querying review content. Query results
  and existing summary shape are unchanged. Review write ownership, verified
  purchase and banned-user protections remain in place.

## Evidence and limits

- 88 tests / 5 suites pass, covering proxy security, review API, security routes,
  existing policy pages and new information pages.
- 100% statements/branches/functions/lines scoped to proxy, review route,
  policy shell and about/FAQ pages. This is not repository-wide coverage.
- Changed-file no-cache ESLint passes with zero warnings; diff check passes.
- The initial 77-test run passed but lacked coverage for existing banned-write
  branches; the final run includes security-routes and meets unchanged coverage
  thresholds. No exclusions or suppressions added.
- Production failure diagnosis is based on code: guest review requests were
  blocked by the proxy. Other deployment/database failures are not ruled out.
  Deploy and verify the actual request/status in a browser before acceptance.

## Not silently changed

- Brand/catalog price: requires operator confirmation and/or reproducible
  network/browser evidence. No production product data was rewritten.
- Cart counter discrepancy and price discrepancy: still require reproduction
  with session, variant and request state recorded.
- Empty blog: no invented articles were published. Quantity selector is a
  separate purchase-UX enhancement, not an assumed cause of these failures.
- `/install` redirect after completed installation is intentional in code;
  installation guards were not weakened or removed.
- No admin actions, OTP, payment, order, upload, inventory or production writes.
  Admin mutation tests require disposable staging data and appropriate access.

## Release / rollback

Require current-commit CI/build/e2e, approved informational copy, and browser
checks that footer links resolve, guest reviews load, unpublished IDs return
404 and unauthenticated review mutations remain blocked. Public review queries
retain existing unpaginated behavior; pagination/rate-budget changes are outside
this bounded fix and remain a resource-hardening follow-up.

Rollback: revert these code/locale/test changes; no schema/data restore needed.
No commit, PR, deployment or production fix is implied by this implementation.
Full local lint/typecheck results follow when complete.

## Final local gates

Full lint exits 1 with 37 errors / zero warnings in other files. Application
and test typechecks exit 2, reporting missing generated Prisma modules and
cascading diagnostics. No diagnostics name these changed routes, policy shell,
proxy or new tests, but neither project typecheck is accepted as passing.
Dependencies were installed without generation scripts; no generated-client,
build or live deployment success is claimed. CI must validate with generated
types. The scoped lint, 88 tests and 100% coverage above passed on stable source.

## Next pass — product policy and announcement copy

- SellerInfoCard now accepts explicit labeled policy links rather than free-text
  promises. The actual PDP links to terms, returns, shipping and FAQ, using
  translated labels. BuyBox links to terms instead of asserting authenticity.
- DeliveryTag keeps the catalog's fast/standard classification but no longer
  promises shortest-possible arrival or a fixed working-day window. It directs
  the shopper to checkout details. The catalog flags themselves are unchanged.
- The global announcement is a neutral catalogue link, not an evergreen
  "until today" promotion. Its icon is a shopping bag rather than a discount
  badge. Session dismissal, storage-error handling and destination are unchanged.
- Old unused footer locale keys are not a new guarantee: rendered footer/PDP
  affordances use policy links. No brand, price, stock, campaign data or existing
  approved policy terms were rewritten in production.

Verification for this pass:

- 196 tests / 4 files pass (product components, layout components, composed
  PDP/admin-page regressions and gaps-e server-render paths).
- 100% all four coverage metrics for seller-info-card, buy-box, delivery-tag and
  promo-top-banner. Initial selection missed the existing server snapshot;
  adding its existing importer suite closes coverage without changing thresholds.
- The earlier proxy/reviews/about/FAQ/policy selection reran: 88 tests / 5 files
  pass. Both selections are focused regression evidence, not full-suite signoff.
- Changed TS/TSX files for this pass pass no-cache ESLint with zero warnings;
  diff check passes. Full gates are recorded below after completion.
- No new browser, deployment or live network acceptance performed. After
  deployment, verify policy links, fast/standard product labels, mobile buy-box
  layout and announcement dismissal in a real browser.

Still open: operator reconciliation of conflicting brand metadata, reproducible
price/cart-counter discrepancies, blog content and the separate quantity-selector
UX enhancement. Previous security, performance and staging acceptance gates
remain open. No commit, PR or deployment was performed in this pass.

Final next-pass gates: full local lint fails with 37 errors / zero warnings.
Application and test typechecks both exit 2 with missing generated Prisma modules
and downstream diagnostics, including inferred query-result callbacks in the
composed product page. No full lint/typecheck/build pass is claimed. No type
weakening, lint suppression or generated Prisma code was added to bypass these
failures; generated-client CI remains required.
