# Phase 2 increment — accessible hero rotation

Status: implemented with targeted tests; browser/deployment acceptance pending.

## Baseline and changes

The existing Embla hero rotated every five seconds without an explicit pause
control or reduced-motion check. Retain its images, links, RTL direction,
reserved aspect ratios, first-image priority, empty state and navigation.

Changed files:
- `src/components/home/hero-slider.tsx`: visible pause/play icon button with
  Persian accessible labels (optional label overrides); reduced-motion media
  subscription via useSyncExternalStore, with conservative SSR snapshot;
  autoplay starts only after the client preference is known and Embla is ready.
  Reduced motion suppresses automatic rotation and the rotation control, while
  manual navigation remains. Hover, keyboard focus on content, touch/pointer
  interaction and manual navigation persistently pause rotation until the user
  explicitly restarts it. Rotation-control interaction is exempt so pressing
  pause cannot accidentally restart playback. Preference and interaction
  listeners and autoplay are cleaned up on unmount. Single/empty rails do not
  rotate. Native region event listeners avoid assigning keyboard interaction
  semantics to a noninteractive section.
- `tests/unit/digikala/hero-motion.test.tsx`: pause/resume, persistent hover/
  focus/touch pause, initial and live reduced-motion settings, manual navigation,
  single banner, Embla-not-ready, SSR and subscription cleanup regressions.
- This document.

No schema, dependency, price/stock/sales/payment logic, fabricated campaign data,
font or global RTL changes. No new query or media asset. No performance score
or completed visual redesign is claimed. Bundled Next server/client component
guidance and installed Embla autoplay options were read before implementation.

## Validation

```sh
npm ci --ignore-scripts --no-audit --no-fund
npx vitest run tests/unit/digikala/hero-motion.test.tsx tests/unit/digikala/home-components.test.tsx tests/unit/pages/storefront-homepage.test.tsx --coverage --coverage.include=src/components/home/hero-slider.tsx
npx eslint src/components/home/hero-slider.tsx tests/unit/digikala/hero-motion.test.tsx --max-warnings 0
npm run db:generate
npm run typecheck
npm run build
git diff --check
```

Results: **24 tests / 3 files passed**, including existing homepage regressions.
Hero source coverage: **100% statements, branches, functions and lines** in this
scoped run. Embla/autoplay are mocked in unit tests: this proves state, calls,
subscriptions and rendering, not real browser timing or animation behavior.
Targeted ESLint passed with zero warnings; diff check passed. Initial lint
issues were corrected (including moving section interaction listeners to a
cleaned-up native subscription), not suppressed.

Prisma generation failed on TLS/network access to binaries.prisma.sh. Local
typecheck and build failed with missing generated Prisma client and downstream
errors. Full local lint and repository-wide coverage not rerun in this increment;
no claim that those gates pass for this patch.

## Previous gate update

PR #141 now has **successful quality (including full coverage and application/
test typechecks), lint and both unit jobs**, plus a successful Vercel preview.
Its e2e job was still pending at inspection. This closes the previously reported
coverage failure for that commit only, not acceptance of this new patch or the
larger storefront phases. Production runtime/browser acceptance remains separate.

## Deployment, review and rollback

Follow `docs/release-runbook.md`; deploy staging only after new CI gates pass.
No SQL/database operation is needed. In a real browser at 360/390/768/1024/1440px:

1. With at least two admin banners, verify normal five-second rotation and
   pause/resume using mouse and keyboard; confirm no restart after leaving hover
   or focus until explicitly requested. Test touch drag and manual arrows/dots.
2. Enable reduced motion before load and while rotating: verify no automatic
   rotation and working manual navigation. Verify SSR hydration and no console
   warnings. Test single/empty banner states and navigating away/back.
3. Check the icon control's contrast, focus visibility, Persian labels, touch
   size, image overlap and RTL placement. Screen-reader and visual review are
   pending, not established by DOM assertions.
4. Capture baseline and updated performance traces; first hero request priority,
   image sizes and reserved dimensions are unchanged by code inspection, not
   measured performance evidence.

Security review: this patch adds no network endpoint or user-data logging.
Visual, real Embla timing, staging and performance reviews remain pending.
Rollback: revert the listed files or redeploy the previous known-good release;
no database rollback is necessary.
