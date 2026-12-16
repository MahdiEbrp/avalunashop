# Preserve login return paths across method changes

The storefront method switch previously rebuilt its query with only `method`, dropping a cart's `next=/checkout`. Verification already consumed `next` through `safeNextPath`, but switching from email to phone silently returned the shopper home instead.

The switch now allowlists `method` and a `safeNextPath`-validated `next`. It does not copy arbitrary incoming query parameters. Contact details and OTP stay in component state. Unsafe return paths are discarded; verification retains its existing safe home fallback. No auth endpoint, schema, cart merge, order or payment behavior changed.

## Verification

- 135 tests passed across login form and hardening suites.
- Added nine regression cases: both switch directions preserve a local path with query/hash while dropping unrelated/contact/OTP parameters; six unsafe paths are discarded; a simulated email-to-phone navigation followed by fake OTP verification returns to checkout.
- Application and test TypeScript checks, changed-file ESLint, and `git diff --check` passed.
- Full repository lint was attempted but stopped after exceeding the targeted validation time budget; no full-lint, full-suite or coverage success is claimed for this slice.

## Remaining acceptance

Browser/staging validation remains outstanding. The navigation regression applies the router mock's emitted URL and uses fake OTP responses; it is not a real Next browser navigation or live OTP test. No live OTP, orders, payments, production writes or deployment were performed.
