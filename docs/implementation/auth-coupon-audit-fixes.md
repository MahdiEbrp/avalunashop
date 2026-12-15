# AV-01–04: local security regression evidence

## Changes

- AV-01: replace the public `/api/admin/auth` prefix with an exact allowlist of password sign-in, email OTP try/verify, reset-password and logout. Self-credential routes and future auth endpoints now traverse JWT, session revocation and identity stamping; existing CSRF and mutation rate limits remain.
- AV-02: both self-credential handlers use `requireAdminSelf`, requiring proxy identity, an active database account and a recognized staff role. No users-management permissions were added. Reads and writes remain bound to `actor.id`; supplied target ids are ignored. Existing password verification, audit, recovery codes and session revocation remain. Tests cover restricted roles and missing/unknown/inactive identities.
- AV-04: `TRUST_PROXY=false` overrides every IP header. Vercel's special header requires `VERCEL=1`; Cloudflare's requires the existing `TRUST_CLOUDFLARE_PROXY=true` setting. Other proxy behavior remains unchanged. Operators must ensure ingress overwrites trusted headers and blocks direct-origin access; application tests do not prove production ingress sanitization.
- AV-03: conditional coupon stock reservation now acquires the row lock before counting consuming orders for the caller. Under PostgreSQL READ COMMITTED, a waiting transaction's later count sees the previous holder's committed order. Rejection throws out of the checkout transaction, rolling the stock decrement back. No schema change.

## Executed locally

- Seven targeted Vitest files: **210 tests passed** (proxy, permission gate, rate limiter, both credential handlers, storefront routes, admin refusal contract).
- The IP suite was rerun after reusing the existing Cloudflare configuration flag: **20 passed**.
- `npm run typecheck`: passed.
- `npm run typecheck:tests`: passed.
- ESLint on changed application/test files and the new local SQL check: passed, zero warnings.
- `git diff --check`: passed.
- Disposable PostgreSQL **18.1**, two independent connections and explicit READ COMMITTED transactions: old count-before-lock ordering reproduced **2 consuming orders with cap=1**. Reservation-before-count passed **10 iterations**, each leaving one consuming order and stock=2 from an initial stock=3 after the rejected contender rolled back.

SQL reproduction command (local disposable DB only):

```sh
COUPON_TEST_DATABASE_URL=postgresql://USER:PASSWORD@127.0.0.1:PORT/DB \
  node scripts/local-db/check-coupon-concurrency.mjs
```

The script refuses non-loopback hosts, never reads the application's DATABASE_URL, and creates/drops a uniquely named test schema. It requires a running disposable PostgreSQL and uses the existing `pg` dependency. Database binaries/data used here are ignored local tooling, not application dependencies.

## Evidence boundaries / remaining release gates

The PostgreSQL check executes SQL corresponding to the reservation/count invariant against minimal tables; it is **not** the full Prisma checkout handler. The route unit regression separately pins reservation-before-count ordering. Proxy-to-credential-state tests use real proxy JWT verification and forwarded headers with a mocked database; password-handler tests exercise role access, caller-only writes and session revocation separately.

No production writes, deploy, PR, full browser checkout, production ingress spoofing test, full-suite coverage gate or staging acceptance were performed. Limited-role security-tab discoverability/browser UX still needs field verification. The other 20 findings mentioned in the external audit were not supplied and are not covered by this work.
