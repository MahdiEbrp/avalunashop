# Shared storefront cart session

## Scope

The storefront layout now owns a single User → Cart provider pair around the header, page content, and mobile navigation. Existing widget/page provider wrappers reuse an ancestor rather than forking state or fetching another profile; standalone usage still creates its own provider.

Previously, the header/mobile/PDP providers had no user context, while checkout fetched its own profile. Member mutations could therefore update one widget while others read guest storage. Account cart mutations were also copied into guest localStorage.

Member cart updates now stay in shared in-memory state. Guest mutations continue to publish through the existing local-cart external store. While the user profile is loading, the cart stays unknown and ignores dispatches rather than presenting or overwriting the guest cart as the account cart.

No schema, API, payment, order, OTP, or deployment changes. This is prerequisite state wiring, not an implementation of the deferred auth drawer.

## Local verification

- 229 tests passed across 10 targeted files: state providers/session, checkout, cart UI, storefront layout/routes, PDP navigation, and hooks/state.
- The new integration harness uses real nested User/Cart providers with a fake profile response. It verifies one profile fetch, shared member/guest mutations across three widget branches, the loading guard, and preservation of guest storage during member mutations.
- Application and test TypeScript checks passed.
- ESLint passed for all changed TS/TSX files; git diff whitespace check passed.
- Full repository lint was attempted but exceeded 180 seconds and was stopped; no full-lint success claimed.
- Existing checkout/root-layout/chart test warnings were emitted; the targeted tests passed.

## Remaining acceptance gates

Browser/staging checks with a test account must verify that header mini-cart, mobile badge, PDP quantities, cart page and checkout agree after a mutation and client navigation. Reload should restore server-authoritative account data. Verify guest storage remains separate across login/logout and profile/network failure states. No live account, order, payment, OTP request, database write, or production deployment was used for this verification.
