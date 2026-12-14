# Storefront phase 1 — implementation, not final acceptance

## Scope and audit

The baseline still had a sticky two-row header, a two-line city selector in
row one, no autocomplete limiter, and proxy authentication on autocomplete.
Only phase 1 is implemented here. No schema, SQL, payment, stock, price, font,
or campaign data changed. Baloo Bhaijaan 2 and Persian RTL remain unchanged.

Changed files:
- `src/components/layout/header.tsx`: 64px sticky first row; secondary navigation is a non-sticky sibling.
- `src/components/layout/location-selector.tsx`: single-line city in second row.
- `src/components/layout/search-bar.tsx`: existing secondary token for stronger input contrast.
- `src/components/product/product-section-tabs.tsx`: 64px offset on mobile as well as desktop.
- `src/app/api/products/suggest/route.ts`: 60/minute/IP, 429/Retry-After/no-store, logged intentional fail-open.
- `src/lib/rate-limit.ts`: autocomplete policy, existing atomic shared limiter reused.
- `src/proxy.ts`: allow anonymous GET only on exact autocomplete path; identity stripping retained.
- `tests/unit/digikala/header-contract.test.tsx`: header/offset DOM contract.
- `tests/unit/digikala/api-suggest.test.ts`: 71-call burst, independent IP, backend-error behavior.
- `tests/unit/proxy.test.ts`: guest access, identity stripping, POST protection.

Existing listing filters top-20, buy-box top-24, and section scroll-mt-28 clear
64px header/tab offsets by code inspection; browser validation remains required.

## Commands and evidence

Executed 2026-12-04:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run db:generate
npm run typecheck
npm run build
npx vitest run tests/unit/digikala/header-contract.test.tsx tests/unit/digikala/api-suggest.test.ts tests/unit/lib/rate-limit.test.ts tests/unit/proxy.test.ts tests/unit/digikala/layout-components.test.tsx tests/unit/digikala/product-components.test.tsx
npx eslint src/components/layout/{header,location-selector,search-bar}.tsx src/components/product/product-section-tabs.tsx src/lib/rate-limit.ts src/proxy.ts src/app/api/products/suggest/route.ts tests/unit/digikala/header-contract.test.tsx tests/unit/digikala/api-suggest.test.ts tests/unit/proxy.test.ts --max-warnings 0
git diff --check
```

Targeted tests: **186 passed / 6 files**. The burst is a hermetic route test,
not a deployed load test. No full coverage or full-suite claim.
Prisma generation failed on TLS access to binaries.prisma.sh; typecheck fails
with missing generated Prisma types and downstream errors. Build fails with
missing Prisma client module. Neither gate is accepted. Initial lint command had
a mistaken .tsx test suffix; corrected command found an empty mock callback,
which was fixed before final lint. No live browser/visual test executed.

## Security and deployment gates

On Vercel only trust its platform IP header when VERCEL=1. Cloudflare's header
is ignored unless TRUST_CLOUDFLARE_PROXY=true; enable only when direct origin
access is blocked and Cloudflare overwrites the header. Other deployments use
the existing clientIp hop policy: configure trusted proxies to overwrite headers,
set TRUSTED_PROXY_HOPS for the actual topology, or TRUST_PROXY=false to group
untrusted traffic under unknown. Do not expose an origin that accepts forged IP
headers. Validate this on the real topology before acceptance.

Configure shared Upstash Redis (existing supported credentials); memory fallback
is per instance and cannot guarantee a global quota. Redis errors are logged
without request/IP/query or backend secrets and deliberately permit public search.
Monitor SUGGEST_RATE_LIMIT logs and 429 rates; no authentication/checkout failure
policy is weakened. Short/empty queries count too. This uses fixed windows, not
a sliding-window guarantee.

Follow `docs/release-runbook.md`. First obtain passing generation/typecheck/build
in CI, then deploy staging, verify guest autocomplete and 71 requests from one
verified IP (60 successes, 11 throttles inside a window), repeat with another IP,
verify Retry-After and no caching, and simulate Redis failure in staging.
Verify header/city/search/menu at 360/390/768/1024/1440px, scroll secondary row
away, check sticky tabs/filters/buybox, long city names, keyboard focus, search
suggestions and modal layering. Check Cloudflare/direct-origin spoof resistance.
No performance score is claimed. Staging, browser, distributed Redis/IP checks,
full CI/coverage and final acceptance are **pending**; phases 2–7 not started.

Rollback: redeploy the previous known-good deployment or revert this phase's
listed files and redeploy. No database rollback or destructive command required.
