# Storefront continuation — coverage gate follow-up

Status: partial remediation, not final phase acceptance.

## Evidence and priority

Before extending the phase 2 design, inspected PR #139 checks and job
151548668342 (run 49259227100). GitHub's job API reports successful dependency
audit, Prisma generation, application and test typechecks. Separate lint and
server/client unit jobs passed; Vercel preview passed. The quality job failed
at `Unit tests with 100% coverage`, so e2e was skipped. This is not a successful
full CI result. Preview success is not production/browser acceptance.

The failed log download was blocked by network access to the Actions log host.
Annotations are accessible through the GitHub API; they identify eight
under-covered entries but truncate several paths. The annotations' numeric
"missing lines" values are misparsed percentages, not reliable source line
numbers. No production bug was inferred from those numbers.

## Changes

- `tests/unit/digikala/api-suggest.test.ts`: explicitly test Vercel, Cloudflare
  and generic proxy deployment configurations. Assert the selected IP bucket,
  successful response and no database query for a short search.
- `tests/unit/lib/product-url.test.ts`: cover maximum-length truncation on a
  word separator.
- `src/lib/product-url.ts`: remove the unreachable final empty-string fallback.
  A regex match starts with a letter/number, and the null-match fallback is
  already `product`; neither can become empty after 120-code-point truncation
  and trailing-hyphen removal. Existing fallback behavior remains tested.
- `tests/unit/ui/product-details.test.tsx`: cancelled selection, size/extension
  rejection, WebM failure and unsafe upload URL recovery, optional video and
  fulfillment details. Existing successful MP4 upload/removal remains covered.
- This document.

No coverage config, thresholds or exclusions changed. No new ignore directives,
schema, dependencies, payment writes, font or layout changes.

## Commands and results

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run test:unit:coverage
# Full coverage launched in background, then stopped after several minutes
# to bound this iteration. It did not produce a final full-suite verdict.
npx vitest run tests/unit/digikala/api-suggest.test.ts tests/unit/lib/product-url.test.ts tests/unit/ui/product-details.test.tsx --coverage --coverage.include=src/app/api/products/suggest/route.ts --coverage.include=src/lib/product-url.ts '--coverage.include=src/app/admin/**/product-video-field.tsx' '--coverage.include=src/app/\(store\)/**/product-extras.tsx'
npx eslint src/lib/product-url.ts tests/unit/digikala/api-suggest.test.ts tests/unit/lib/product-url.test.ts tests/unit/ui/product-details.test.tsx --max-warnings 0
npm run db:generate
npm run typecheck
git diff --check
```

Scoped run: **26 tests / 3 test files passed**. All four selected source files
have **100% statements, branches, functions and lines**. This scoped invocation
is diagnostic, not a substitute for the unchanged repository-wide CI gate.
Initial new recovery assertions accidentally matched the output element's
implicit status role; corrected to assert that the upload input is re-enabled.
Scoped lint and diff check passed. Prisma generation still fails fetching
binaries.prisma.sh with a TLS/network error; local typecheck fails due to the
missing generated Prisma client and downstream errors. Build was not rerun in
this test-focused follow-up. Full lint/coverage and browser acceptance are not
claimed.

## Remaining gates

CI also reported `step-basic.tsx` and truncated entries ending in
`...te-action.tsx`, `...nt-picker.tsx` and `page.tsx`. Their complete paths and
uncovered branches still need a completed full coverage report; they are not
claimed fixed here. Do not lower the 100% threshold to bypass them.

Next: complete that report in CI, add targeted regressions for the remaining
paths, obtain a green quality job and e2e, then resume the phase 2 visual work.
The browser, staging/IP topology and performance gates in the phase documents
remain open.

Deployment follows `docs/release-runbook.md`; no database operation is needed.
Rollback: revert the listed files or redeploy the previous known-good build.
The only runtime change is an equivalent slug return, so no visual difference
is expected; no browser visual verification was performed.
