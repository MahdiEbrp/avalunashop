# Phase 1 — header, search and location completion pass

## Status and boundary

Implementation and targeted regression pass complete; **deployment/browser
acceptance is blocked, not signed off**. This document supersedes the phase-1
remaining-work description in the consolidated report, not the later phases.
The previous `storefront-phase-01.md` is historical evidence, not current results.

Current branch: `arena/3b81d184-avaluashop`, based on
`4e28e9699c1339d197082f2c21e7e555dd26af0f`.

## Findings closed

| Finding | Implementation / evidence |
| --- | --- |
| Mobile users cannot select city from header | Secondary non-sticky row is present at every viewport; only desktop navigation links remain desktop-only. The same city provider and modal are reused. |
| Header can crowd small screens | Header opts into the existing Logo's new compact mobile treatment: icon-only below sm, full wordmark from sm. Accessible brand name remains. No font changes. |
| Long city names stretch the row | Bounded selector with min-width reset and truncated city text; full city remains in accessible label. Expanded state is exposed. |
| Mobile search is inside a backdrop-filter sticky containing block | Radix dialog content is portaled to the document, outside header. Shared dialog root/trigger/portal/title and installed Radix content primitive supply modal focus trapping, Escape, focus return and scroll locking rather than bespoke handlers. |
| Background search options remain exposed during mobile search | Modal accessibility isolation plus suppression of the desktop suggestion list while the mobile overlay is open. |
| Clear button works only on mouse down | Real click activation works with keyboard, pointer and assistive-technology activation; clear returns focus to the appropriate input. |
| Suggestion/product activation is mouse-only | All suggestion chips and result actions use click activation, with mouse down used only to retain input focus. Tests verify exactly one navigation per pointer activation. |
| Old autocomplete response can overwrite a later query | Success and error paths check aborted signal before publishing state, including transports that settle after abort. Query changes clear old results and active index. |
| Invalid ARIA selection / stale Enter destination | Expanded, controls and active-descendant reflect visible options; arrow keys do not select nonexistent rows. Escape clears selection but preserves desktop input focus. Enter respects IME composition. |
| City choices claim unsupported listbox keyboard semantics | City choices are native pressed buttons in a labeled group, usable with Tab/Enter/Space without pretending to implement listbox arrow navigation. |
| Inconsistent cache behavior around rate limiting | All autocomplete responses are no-store, including empty/short, successful, degraded DB-error and existing 429 paths. |

Menu trigger exposes the provider's expanded state. Existing 64px sticky primary
row, scrolling secondary row, RTL, Baloo Bhaijaan 2 and design tokens remain.

No schema, SQL, dependency, payment, stock, price or API write behavior changes.
City is a preference; this does not promise a shipping quote, supported service
area or location detection. No geolocation permission is requested.

## Validation

Relevant installed Next server/client-component guidance was read before changes.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx vitest run tests/unit/digikala/{phase-one-search,header-contract,layout-components}.test.tsx tests/unit/digikala/api-suggest.test.ts tests/unit/lib/rate-limit.test.ts tests/unit/proxy.test.ts --coverage '--coverage.include=src/components/layout/{header,logo,search-bar,search-suggestions,location-selector,address-modal}.tsx' --coverage.include=src/app/api/products/suggest/route.ts
npx eslint src/app/api/products/suggest/route.ts src/components/layout/{address-modal,header,location-selector,logo,search-bar,search-suggestions}.tsx tests/unit/digikala/{api-suggest.test.ts,header-contract.test.tsx,layout-components.test.tsx,phase-one-search.test.tsx} --max-warnings 0
npm run lint
npm run db:generate
npm run typecheck
npm run typecheck:tests
npm run build
git diff --check
```

- **148 tests / 6 files passed**; **100% statements, branches, functions and
  lines across all seven changed runtime files**. Coverage settings unchanged.
  This is scoped coverage, not a fresh whole-repository coverage result.
- Changed-file ESLint passed with zero warnings; diff check passed.
- The 71-request unit burst remains 60 accepted / 11 throttled, another identity
  accepted; existing limiter/proxy regressions run in the same command. Added
  regression verifies untrusted forwarded/platform headers collapse to unknown
  when proxy trust is disabled. These are hermetic tests, not ingress proof.
- Prisma generation failed on network/TLS access to `binaries.prisma.sh`.
  Application and test typechecks report missing generated Prisma client and
  downstream errors. Build fails with missing Prisma module. No TLS bypass,
  generated stub, weaker type settings or changed coverage exclusions used.
- Full lint was executed; initial run reported 129 errors, including an
  intermediate search-handler complexity issue since fixed and unrelated
  type-aware diagnostics in files depending on the missing Prisma client.
  Final stable-source lint outcome is recorded below when available. No full
  lint success is claimed based on changed-file lint.
- Current-patch full unit coverage, real browser/visual/screen-reader checks,
  deployment e2e, security ingress and distributed Redis checks remain open.

## Executable staging acceptance procedure

Only use an approved staging deployment with isolated test data and shared Redis.
Do not redirect production traffic, alter production environment variables, take
production Redis offline, or fake acceptance by sending arbitrary X-Forwarded-For
headers from a public client. Do not put credentials or deployment bypass tokens
in committed scripts, reports or query strings.

### 1. Build and identity prerequisite

1. Obtain green current-commit CI (generation, lint, app/test typechecks, build,
   full coverage and e2e). Prior PR success does not validate this patch.
2. Record the staging commit SHA and approved origin in the private release
   record; confirm the preview is actually that SHA, not main's older deployment.
3. Verify shared Upstash Redis is configured on every staging instance, and
   `REQUIRE_REDIS_RATE_LIMIT=true`. Confirm the secret values privately; do not
   print/decrypt secrets for the report.
4. Vercel: confirm platform-controlled VERCEL=1 and edge-overwritten platform IP
   identity. Cloudflare: trust its header only if direct origin access is blocked
   and Cloudflare overwrites it. Otherwise leave Cloudflare trust false. Other
   ingress: pin TRUST_PROXY / TRUSTED_PROXY_HOPS to the real topology.
5. Ensure two runners have distinct verified egress identities. Separate tabs or
   spoofed forwarded headers do not constitute separate clients.

### 2. Read-only quota probe

On runner A, wait at least 61 seconds without autocomplete traffic from its
identity, then run this Node 20+ snippet with STAGING_ORIGIN set explicitly to
approved staging. It sends exactly 71 public GETs, no cookies or identity headers.
The short query deliberately avoids catalog DB work while still consuming quota.

```sh
node --input-type=module <<'JS'
import assert from 'node:assert/strict'
const origin = new URL(process.env.STAGING_ORIGIN)
assert.equal(origin.protocol, 'https:')
assert.equal(origin.username + origin.password + origin.search + origin.hash, '')
assert.equal(origin.pathname, '/')
const start = Date.now()
const rows = await Promise.all(Array.from({ length: 71 }, async () => {
  const response = await fetch(new URL('/api/products/suggest?q=x', origin), {
    redirect: 'manual', signal: AbortSignal.timeout(15000), cache: 'no-store',
  })
  const row = { status: response.status, cache: response.headers.get('cache-control'), retry: response.headers.get('retry-after') }
  await response.arrayBuffer()
  return row
}))
assert.ok(Date.now() - start < 60000, 'window elapsed; result is inconclusive')
assert.equal(rows.filter(r => r.status === 200).length, 60)
assert.equal(rows.filter(r => r.status === 429).length, 11)
for (const row of rows) {
  assert.equal(row.cache, 'no-store')
  if (row.status === 429) assert.ok(Number(row.retry) > 0 && Number(row.retry) <= 60)
}
console.log('PASS: 60 accepted, 11 throttled, no-store and Retry-After valid')
JS
```

Save only the summary and commit SHA. A 401/redirect from deployment protection,
missing credentials, timeout, prior usage, window rollover or 71 successes is
**not** a pass. While A is throttled, runner B must get 200. Repeat across
instances/regions and confirm the same identity cannot gain a fresh quota simply
by landing on another instance. After Retry-After expires, A must get 200.

### 3. Spoof/outage acceptance

- While A is throttled, vary attacker-supplied cf-connecting-ip,
  x-vercel-forwarded-for, x-forwarded-for and x-real-ip one at a time. In the
  actual configured ingress, they must not bypass A's quota. Do not publish raw
  IPs or header values. Unit coverage is not evidence of proxy overwriting.
- Use only an isolated staging Redis/backend to simulate unavailability. Public
  autocomplete must deliberately fail open with the redacted
  SUGGEST_RATE_LIMIT diagnostic; no raw IP/query/Redis credentials in the log.
  Verify recovery afterwards. Never change checkout/auth failure policies.
- Memory fallback cannot satisfy a global multi-instance quota. Fail-open means
  search quota is intentionally not guaranteed during a Redis outage; acceptance
  must explicitly acknowledge this availability tradeoff.

### 4. Browser matrix and signoff

Widths: **360, 390, 768, 1024, 1440px**, both guest and member. Also test 200%
zoom, a long saved city, touch, keyboard and reduced motion. At each width:

- Header fits without horizontal page overflow; brand accessible name, menu,
  search, account and cart reachable. At 360/390 only the compact mark is shown.
- Only the 64px first row sticks. City row scrolls away. Desktop navigation is
  visible from lg; mobile menu and bottom navigation work below lg.
- Open city selector with keyboard, filter, select via Enter, verify displayed
  city and persistence after reload. Close with Escape and check focus return.
- Open mobile search, scroll page/results, verify viewport coverage and no page
  scroll behind it. Tab/Shift+Tab stay inside; close button/Escape restores trigger.
- Type rapidly under slow network; clear via keyboard; confirm no stale options.
  Check IME Enter, arrows, active-descendant existence, result click, suggestion
  chip activation and show-all navigation. No duplicate desktop suggestions
  appear behind the mobile dialog. Test server failure, 429 and no matches.
- With autocomplete closed, Escape must not cause focus loss on desktop.
- Open search/city/menu from a scrolled page; dialogs remain above sticky header,
  bottom nav, product tabs and buy box. Confirm no clipping or focus escape.
- Listing filters, PDP tabs and sticky purchase controls do not hide under the
  header, and keyboard focus is visibly indicated. Font remains Baloo Bhaijaan 2.

Attach browser screenshots/traces and redacted staging probe results to the
release record. Until all four sections pass against this commit, phase 1 is
**implemented but not accepted**. No Lighthouse/field performance score is claimed.

## Rollback

Revert this patch or redeploy the last known-good deployment per
`docs/release-runbook.md`. No database rollback, environment mutation, schema push
or destructive command is needed. Retain staging evidence even after rollback.

## Final verification note

The stable-source targeted rerun, including the shared DialogOverlay needed for
Radix scroll locking, again passed **148 tests / 6 files and all scoped metrics
100%**. No runtime or test changes followed that run.

Both full-lint attempts exited 1 (129 reported errors); they are not passes.
The cached full run also reported inconsistent JSX-property diagnostics for
SearchBar which did **not** reproduce with isolated `eslint --no-cache` on that
file. The changed-file lint passed independently. Do not attribute all full-lint
diagnostics to Prisma or dismiss them as resolved: a clean full run with a
generated client remains required in CI. App/test typechecks and build remain
failed locally as described above.

No deployment, environment mutation, DB write, new PR or merge was performed in
this phase. The Vercel connector was available, but it provides deployment
management rather than a browser/HTTP execution tool; the new local code is not
on a deployed SHA. This workspace's outbound-host restrictions prevent running
the staging probe against a Vercel origin directly. No staging probe, Redis
outage injection, production ingress test or screenshot acceptance was executed.
The procedure above is ready for the approved staging runner, not claimed output.
