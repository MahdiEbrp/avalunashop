# Storefront continuation — wishlist interaction reliability

Status: implemented with targeted regressions; new-patch CI/browser acceptance open.

## Prior gate

PR #143 now has successful quality, lint, server/client unit, e2e and Vercel
preview checks. That validates the previous commit, not this increment or
production visual/performance acceptance. The seven-phase release gates in
`storefront-modernization-status.md` still apply.

## Finding and changes

WishlistHeart previously permitted overlapping optimistic writes, silently
reverted failed writes, and retained local state if its product/authentication
inputs changed. An old read could finish after cleanup and update stale state.

Changed files:
- `src/components/product/wishlist-heart.tsx`: remount local state when product
  id or the observed authenticated boolean changes; ignore aborted initial
  reads; serialize writes per heart with an immediate ref guard plus saving
  state; expose disabled/aria-busy/spinner feedback; retain optimistic toggle
  and roll back failed HTTP/network writes with a localized error toast; abort
  outstanding requests on cleanup and suppress stale abort error notifications.
  Hover scaling respects reduced-motion CSS. Guest login behavior unchanged.
- `src/message/fa.json`: localized wishlist update failure message.
- `tests/unit/digikala/wishlist-races.test.tsx`: batched duplicate clicks,
  pending-state feedback, HTTP/network rollback and retry, stale reads after
  product change, logout-state reset and aborted read/write cleanup.
- This document.

No endpoint, request body/method semantics, database/schema, dependency, pricing,
stock or payment mutation changed. Existing Next client-component guidance was
read before implementation. No persistent/shared wishlist cache was introduced.

## Commands and evidence

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx vitest run tests/unit/digikala/wishlist-races.test.tsx tests/unit/digikala/product-components.test.tsx tests/unit/digikala/home-components.test.tsx tests/unit/digikala/storefront-accessibility.test.tsx --coverage --coverage.include=src/components/product/wishlist-heart.tsx
npm run lint:changed -- src/components/product/wishlist-heart.tsx tests/unit/digikala/wishlist-races.test.tsx
npm run db:generate
npm run typecheck
git diff --check
```

**81 tests passed / 4 files**. WishlistHeart scoped coverage is **100% statements,
branches, functions and lines**; this is not a new repository-wide coverage
claim. Changed-file ESLint and diff check passed with zero warnings. Initial
lint issues in test callbacks were fixed, not suppressed.

Prisma generation failed on TLS/network access to binaries.prisma.sh; application
typecheck failed with missing generated client and downstream errors. Full local
lint/coverage, test typecheck, build, e2e/stress and actual browser tests were not
rerun in this bounded follow-up. No success claimed for those new-patch gates.
Coverage configuration and thresholds remain unchanged.

## Limits and remaining work

Serialization is **per rendered heart**. Multiple separate hearts for the same
product and cross-tab state are not coordinated; the existing per-card GET
pattern remains. A future shared wishlist provider requires account-identity,
request deduplication, cross-consumer consistency and logout isolation tests
before replacing that behavior. No performance reduction in request count is
claimed here.

The keyed reset occurs when the existing authentication hook observes a changed
boolean; this patch does not replace cookie/session event propagation and cannot
identify an account switch that never changes that observed value. Aborting a
fetch is not a guarantee the server rolled back a write. A later authoritative
GET remains the source of truth after navigation. Toast/disabled behavior is
unit-tested, not screen-reader/browser accepted.

## Release and rollback

Follow `docs/release-runbook.md`. Obtain green new-branch CI, then stage guest
and member scenarios: rapid mouse/keyboard activation, slow success, failed
POST/DELETE, retry, navigating away mid-request, product replacement and
logout/login. Check duplicate product appearances separately and confirm
real error announcements and focus behavior at mobile/desktop sizes.

Security review: no shared cross-user cache or request logging added; API
authorization remains server-owned. Runtime browser/session integration review
and the larger financial/performance acceptance gates remain pending.
Rollback: revert the listed files or redeploy the previous known-good release;
there is no database operation or data rollback.
