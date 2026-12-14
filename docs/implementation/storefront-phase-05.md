# Phase 5 — profile navigation, account recovery and footer

Status: bounded implementation and targeted regressions, **not complete
phase-wide browser/staging acceptance**. No payment, stock, schema, SQL,
dependency, session/authentication backend or credential changes.

## Prior quality failure follow-up

PR #148 quality failed. The GitHub check annotation identifies a missing required
`sellerName` prop on BuyBox in `pdp-gallery-navigation.test.tsx:167`. The fixture
now passes `sellerName="Test seller"`. Unit success had not established test
TypeScript correctness. Previous PR lint/client/server/Vercel passed; e2e was
skipped after quality failure. This patch's targeted gallery test passes, but a
new generated-client CI test-typecheck is required before declaring the quality
failure cleared. CI logs could not be downloaded from the restricted blob host;
the annotation was retrieved from the GitHub API, not inferred from unit logs.

## Implementation

Read AGENTS.md and installed Next server/client guidance, account edit/form and
navigation, addresses/tickets pages, footer and related tests. Reuse existing
Radix dropdown, Card/Button/Loader/form components, RTL, Baloo Bhaijaan 2 and tokens.

- Added `/profile` entry redirect to `/profile/edit`, matching existing account
  links rather than leaving the entry without a page.
- Added shared profile layout and desktop navigation for edit, orders, addresses
  and tickets. Exact/segment-prefix matching marks current destinations with
  aria-current; desktop navigation remains sticky below the header. Content has
  min-width reset. Existing account switcher remains mobile-only, truncates long
  titles, marks its current link and provides a fallback account title.
- Edit profile now has a page heading and loading/error/ready/signed-out states.
  HTTP non-success, malformed JSON/schema and network failures show a generic
  localized alert and retry, not an endless spinner or an error object as a user.
- Successful reads validate/project just nullable name/email/phone using existing
  Zod. Extra private API fields are not retained by the form. Reads use no-store
  and AbortController; late resolve/reject after cleanup is ignored. Changing the
  observed authenticated boolean remounts local state and clears old form data.
  Signed-out state does not fetch and offers login. The existing auth hook's
  cookie/event propagation and same-boolean account switches are **not** fixed.
- Read errors log a fixed diagnostic only, not raw body, account fields, cookies
  or backend error details. No cross-user cache is introduced.
- UserForm accepts the fields it actually reads rather than a full Prisma row.
  Read-only email/phone no longer require nonempty values to permit saving an
  otherwise valid name. Name validation and the PATCH payload remain unchanged:
  only `{ name }` is sent. Contact fields remain disabled; this is not contact
  verification/edit functionality.
- Footer link groups are a named navigation landmark, and support links include
  the existing `/profile/tickets` route. Real policy links and existing responsive
  accordion remain. No invented guarantees, trust badges or policy changes.

## Changed paths

- `src/app/(store)/(routes)/profile/{page,layout}.tsx`
- `src/app/(store)/(routes)/profile/components/{profile-navigation,switcher}.tsx`
- `src/app/(store)/(routes)/profile/edit/page.tsx`
- `src/app/(store)/(routes)/profile/edit/components/user-form.tsx`
- `src/components/layout/{footer,footer-link-groups}.tsx`
- `src/message/fa.json`
- `tests/unit/digikala/profile-account.test.tsx`
- `tests/unit/digikala/pdp-gallery-navigation.test.tsx` (required-prop fixture fix)
- Implementation status and this document.

## Verification

```sh
npx vitest run tests/unit/digikala/{profile-account,layout-components,storefront-accessibility,pdp-gallery-navigation}.test.tsx tests/unit/ui/{gaps-l,gaps-b,gaps-d,final-gaps}.test.tsx tests/unit/forms/storefront-forms.test.tsx --coverage '--coverage.include=src/app/\(store\)/\(routes\)/profile/{page,layout,edit/page,edit/components/user-form,components/profile-navigation,components/switcher}.tsx' '--coverage.include=src/components/layout/{footer,footer-link-groups}.tsx'
npx eslint 'src/app/(store)/(routes)/profile/edit/page.tsx' 'src/app/(store)/(routes)/profile/edit/components/user-form.tsx' 'src/app/(store)/(routes)/profile/components/'*.tsx 'src/app/(store)/(routes)/profile/layout.tsx' 'src/app/(store)/(routes)/profile/page.tsx' src/components/layout/{footer,footer-link-groups}.tsx tests/unit/digikala/{pdp-gallery-navigation,profile-account}.test.tsx --no-cache --max-warnings 0
npm run lint
npm run db:generate
npm run typecheck
npm run typecheck:tests
git diff --check
```

Targeted run: **164 tests / 9 files passed**. All eight changed/new executable
account/footer files are **100% statements, branches, functions and lines**.
This is scoped coverage, not whole-repository validation. Thresholds/exclusions
unchanged. Prior lint issues in JSX conditionals/new test cleanup were corrected,
not suppressed. Final results are recorded below after stable-source verification.

Prisma generation failed on TLS/network access to binaries.prisma.sh; application
typecheck exited 2 with missing generated client/downstream errors. Test typecheck
was started in the same chain, whose timeout interrupted result collection; no
pass is claimed. No generated stubs, TLS bypass or weakened types used. Full lint
outcome is recorded below when available. Current-patch build, complete coverage,
e2e, actual browser and performance validation remain open.

Existing broader tests can emit unrelated React act warnings despite passing;
those logs do not establish browser correctness.

## Remaining phase-five scope / acceptance

- Orders, addresses, order detail and tickets retain their existing individual
  data-loading/error implementations. This patch does not pretend the edit-page
  recovery rewrite covers every account route or that a full profile redesign
  has been accepted.
- Authentication and role enforcement remain server-owned. The layout/nav is not
  an authorization boundary. Test revoked/expired/unverified/banned sessions on
  staging; client logged-in cookie is not proof of authorization.
- Follow `docs/release-runbook.md` and obtain clean current-commit CI, especially
  test typecheck for the previous quality failure, before approved staging.
  Record the exact commit; no production environment/DB mutation is needed.
- Browser matrix 360/390/768/1024/1440px, 200% zoom, RTL, keyboard, touch and screen
  reader. Account root resolves, desktop nav highlights nested detail routes,
  mobile dropdown is reachable, long labels do not overflow, visible focus and
  sticky-header offsets remain correct. Inspect SSR/hydration behavior; mocks
  do not prove a real browser session transition.
- Edit flow: slow response, valid profile including null phone/email, HTTP
  401/403/500, null/malformed JSON, network failure, retry, unmount/navigation,
  logout while reading and login again. No stale account data appears, errors
  contain no private details, and alert/status announcements are appropriate.
- Save a name with missing read-only contacts, verify PATCH sends only name and
  contact fields cannot be edited. Check failure/success/retry and refresh against
  the real API. API ownership/security tests remain required, not inferred from
  the UI mock.
- Review all account list/detail/empty/error/mobile states separately, footer
  desktop/accordion behavior, named landmark, ticket/policy destinations and
  legal content with the operator. No new legal approval or performance metric
  is claimed.

Rollback: revert these runtime/translation files and fixture or redeploy the
previous known-good release. No schema/data rollback needed. Retain CI evidence.

## Final verification appendix

Stable-source rerun again passed **164 tests / 9 files**, with all eight targeted
account/footer runtime files at **100% for all four metrics**. The gallery
regression with the required sellerName fixture also passed. No runtime or test
edits followed that rerun. Final changed-file no-cache ESLint passed, zero
warnings; diff check passed.

Full lint completed with exit 1 and **37 errors in other files**. It is not a
pass and these diagnostics were not weakened away. Test-typecheck diagnostics
also completed after the command-chain timeout and contain missing generated
Prisma client/downstream errors; no test-typecheck pass is claimed. Current
branch CI with a generated client is still required to validate the previous
quality failure's repair. Build and complete unit/coverage/e2e suites were not
rerun in this bounded pass. No real browser, auth-session staging, performance
or legal-content signoff was performed.

No commit, push, PR, deployment, production config or data mutation was performed.
