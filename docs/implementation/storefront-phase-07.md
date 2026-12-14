# Phase 7 — security and performance boundaries

## Scope and status

This is the first bounded phase-7 hardening pass, **not security signoff or a
claim that all seven phases are accepted**. Existing Persian RTL, Baloo, design
system, payment/reservation logic and database schema are unchanged.

Inspected existing response headers/CSP, media validation, image configuration
and limiter implementation. Existing protections include fixed-window atomic
Redis limiting, production fail-closed configuration, HTTPS image host
allowlists, CSP/frame restrictions and raster-only media validation. Inspection
and mock/unit tests do not prove deployment topology or distributed enforcement.

## Changes

- `src/lib/media-url.ts`: malformed percent-encoded Blob paths now return false
  instead of throwing URIError through schema validation. Both Cloudinary and
  Blob URLs reject nonstandard ports; explicit HTTPS port 443 remains valid
  after URL normalization. Existing upload folders/formats/host rules remain.
- `next.config.js`: explicitly disable optimizer redirects, local-IP fetching
  and SVG optimization. Restrict both existing remote patterns to the default
  HTTPS port. Cap upstream image response bodies at **5 MiB**, matching the
  existing upload-file cap, rather than Next's documented 50 MB default.
- Keep AVIF/WebP negotiation, existing cache TTL and host allowlist. Remove an
  unmeasured percentage-savings claim from the config comment.
- Tests pin effective exported optimizer configuration and malformed paths,
  nonstandard/default ports, valid encoded filenames and optional uploader
  configuration. No dependency, lint threshold or coverage exclusion changed.

The response-body cap bounds accepted upstream buffering, **not total process
memory**, decoded pixels, request concurrency or total optimizer CPU. Disabling
redirects avoids following a redirect destination and extra network hops; this
is not a proof against every SSRF vector. Existing shared-provider hosts remain
broad within their service; this is not tenant-level origin isolation.

## Verification

- Security/media/config/limiter suites: **70 tests / 4 files pass**.
- Scoped `media-url.ts` coverage: **100% statements, branches, functions, lines**.
- Additional uploader API/library/UI regressions: **45 tests / 4 files pass**.
- Changed TS files: no-cache ESLint passes with zero warnings.
- Exported config passes the installed Next configuration schema validator.
  Config files are excluded from ESLint by the existing repository policy;
  runtime config assertions and the schema check are separate evidence.
- Initial focused coverage lacked uploader configuration branches; tests were
  added and the stable-source run meets the unchanged 100% thresholds.
- `git diff --check` passes. Full lint/typecheck outcomes are recorded below.

Commands:

```sh
npx vitest run tests/unit/lib/{media-url,security-core,image-optimizer-config,rate-limit}.test.ts --coverage '--coverage.include=src/lib/media-url.ts'
npx vitest run tests/unit/api/admin-upload-sources.test.ts tests/unit/api/admin-uploads-blob.test.ts tests/unit/lib/upload-blob.test.ts tests/unit/ui/admin-image-upload.test.tsx
npx eslint src/lib/media-url.ts tests/unit/lib/{media-url,image-optimizer-config}.test.ts --no-cache --max-warnings 0
```

## Required staging compatibility/security checks

Before release, inventory existing banner/product/category/brand images for
sources over 5 MiB or URLs requiring redirects. Such assets may stop optimizing;
re-upload a smaller direct-delivery image rather than broadening hosts or
turning on local IP/SVG access. Explicit nonstandard ports are now rejected.
New configuration does not invalidate images already cached at the CDN.

On a disposable staging deployment, with approved media fixtures, verify:

1. Direct Cloudinary and Blob raster images and local assets render on home,
   listing, PDP, cart and admin upload/preview routes.
2. Oversized source and redirect fixtures are rejected by the actual optimizer;
   config assertions are not an upstream network integration test.
3. Response headers/CSP, session cookies, CSRF rejection, private-response cache
   behavior, production fake-payment rejection and sensitive log redaction.
4. Real ingress handling: forwarded-IP spoof attempts, distributed limiter
   counters across instances, Redis failure behavior and the documented search
   request budget. Do not send stress traffic to production.
5. Current-commit CI/build/e2e with generated Prisma types. Prior PR results do
   not validate this branch. No deployment or infrastructure change is implied.

## Performance measurement protocol — pending, no scores claimed

Use the same staging data, production build, region, browser version and mobile
throttling for baseline and candidate. Test home, listing, PDP and cart at
390px and 1440px, plus RTL keyboard/reduced-motion behavior. Record at least
three cold and three warm runs per route and keep raw Lighthouse reports,
network waterfalls and traces outside Git (or attach to review).

Record median Lighthouse performance/LCP/CLS, transferred image bytes,
requested image widths, cache hit/miss behavior, JS transfer and long tasks.
Check source images below/above the body cap and direct-delivery compatibility.
Do not compare a development server with a production baseline. Use real-user
monitoring for field p75 INP/LCP/CLS; Lighthouse cannot establish field p75.
Targets remain mobile score >=90, LCP <=2.5s, CLS <=0.1 and INP <=200ms,
not achieved outcomes. Investigate and fix regressions before acceptance.

## Rollback

Revert the code/config changes and redeploy the previous known-good release.
No schema/data restore is required. Keep any reviewed replacement media assets;
no automatic deletion/rewrite is part of this change. Security review, measured
performance, browser signoff and earlier phase-specific acceptance remain open.

## Final local gates and prior-PR status

- Full lint rerun after the final test edits: **fails, 37 errors / zero warnings**
  in other files. Diagnostics include missing generated-type fallout and
  unrelated test assertions; they are not all assumed environmental.
- Application and test typechecks fail with missing generated Prisma modules
  and downstream diagnostics. No diagnostics name the changed media/config
  test paths, but neither project typecheck is a pass. Dependencies were
  installed with scripts disabled; no generation/build success is claimed.
- Stable-source media/security/config/limiter coverage run and changed-file
  lint passed after correcting new test issues, without suppression directives.
- PR #152 subsequently passed quality, lint, both unit jobs, e2e and Vercel.
  This historical result does not validate the current phase-7 patch.
- Current-branch CI/build/e2e, optimizer network integration, browser review,
  Lighthouse/traces and field performance remain unexecuted. No commit, new PR,
  deployment or infrastructure mutation was performed in this pass.
