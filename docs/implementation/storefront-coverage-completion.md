# Storefront continuation — remaining targeted coverage regressions

Status: targeted gaps addressed; full repository quality gate still pending.

## Changes (tests only)

- `tests/unit/ui/parent-picker.test.tsx` (new): selecting a parent, returning
  to root, excluding the current category and its descendants, disabled state.
  Exercises the real Radix select rather than replacing it with a mock.
- `tests/unit/ui/product-delete-action.test.tsx`: server/network failures must
  not claim success or refresh the router; confirmation stays open for retry.
  Fetch is mocked: these tests do not delete real products.
- `tests/unit/ui/product-steps.test.tsx`: missing text defaults and short/long
  title/description guidance. Separate mounts avoid an artificial uncontrolled
  to controlled warning when testing intentionally missing initial values.
- `tests/unit/pages/product-url-routes.test.ts`: legacy redirect without a
  query and canonical-slug repair preserving variant and multi-valued query
  parameters. Assert redirect destinations and no product render on redirect.
- This document.

The previous truncated entries were identified as `parent-picker.tsx` and
`product-delete-action.tsx`. Both product URL page wrappers had untested query
branches, so both are explicitly included in the final scoped measurement.
No runtime code, dependency, schema, SQL, financial behavior or styling changes.
No test threshold, coverage exclusion or ignore directive changes.

## Commands and evidence

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx vitest run tests/unit/pages/product-url-routes.test.ts tests/unit/ui/product-delete-action.test.tsx tests/unit/ui/admin-quick-create.test.tsx tests/unit/ui/product-steps.test.tsx tests/unit/ui/parent-picker.test.tsx tests/unit/digikala/api-suggest.test.ts tests/unit/lib/product-url.test.ts tests/unit/ui/product-details.test.tsx --coverage '--coverage.include=src/app/admin/**/product-delete-action.tsx' '--coverage.include=src/app/admin/**/step-basic.tsx' '--coverage.include=src/app/admin/**/parent-picker.tsx' '--coverage.include=src/app/\(store\)/\(routes\)/product/**/page.tsx' '--coverage.include=src/app/\(store\)/\(routes\)/products/*/page.tsx' --coverage.include=src/app/api/products/suggest/route.ts --coverage.include=src/lib/product-url.ts '--coverage.include=src/app/admin/**/product-video-field.tsx' '--coverage.include=src/app/\(store\)/**/product-extras.tsx'
npx eslint tests/unit/ui/product-delete-action.test.tsx tests/unit/ui/product-steps.test.tsx tests/unit/ui/parent-picker.test.tsx tests/unit/pages/product-url-routes.test.ts --max-warnings 0
npm run lint
npm run db:generate
npm run typecheck
git diff --check
```

**72 tests passed / 8 test files**. All **nine selected source files** achieved
100% statements, branches, functions and lines in the final scoped run. This is
not repository-wide coverage or a substitute for the unchanged CI gate.
An initial diagnostic used unescaped parenthesis globs and omitted the page
wrappers; the final command above escapes them and the report lists both pages.
Initial targeted lint found a void shorthand in a waitFor assertion; fixed.

Prisma generation failed with TLS/network access to binaries.prisma.sh. Local
typecheck failed with missing generated Prisma client and downstream errors.
No local typecheck pass claimed. Build and full local coverage not rerun for
this test-only increment. No browser/visual, staging or performance acceptance
claim; prior phase gates remain open.

At inspection, PR #140's Vercel preview, lint and server/client unit jobs passed;
the job API reports application and test typechecks passed, with full coverage
still in progress. Those checks concern the previous commit, not this patch.

## Deployment and rollback

Run full unchanged quality/lint/unit/e2e gates on this branch before accepting
completion. Follow `docs/release-runbook.md`; no database operation required.
These changes only affect tests/docs, not the deployed bundle. Rollback is a
revert of the listed test/doc files. Resume phase 2 visual work after a verified
green gate, retaining the documented responsive and performance reviews.

Final checks: changed-file ESLint and `git diff --check` passed. Full local lint
completed with 44 errors and zero warnings in other files (including Prisma
error-type diagnostics and unnecessary-assertion diagnostics). This environment
has no generated Prisma client; do not rewrite unrelated production/test types
based on that degraded type graph. Full local lint is **not passed**.

PR #140's quality job subsequently completed with failure. Its annotations now
list only the remaining four entries (`product-delete-action`, `step-basic`,
`parent-picker`, and `page`). The scoped run for this patch covers the first
three plus both URL pages at 100%; only a new full CI run can confirm that no
other gaps remain. The quality gate is not claimed green.
