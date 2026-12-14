# Phase 4 — PDP gallery, section navigation and purchase signals

Status: bounded implementation and targeted regression pass; **not final PDP
visual/browser/staging acceptance**. Read AGENTS.md, installed Next client/server
guide, gallery/context, section tabs, desktop/mobile purchase components and
existing variant tests before editing. Existing RTL, Baloo Bhaijaan 2, design
system, shared Modal and variant selection/cart hooks are retained.

## Findings and implementation

- Variant photo already in gallery: previously only a newly prepended image
  changed the image list, so choosing a variant whose photo was already present
  did not select it. An effect now requests its actual index with an immediate
  Embla jump. Newly prepended photos use index zero, without duplicate artwork.
- Gallery reinitialization now refreshes the selected index. The display index
  is clamped while a shortened image array awaits carousel reinitialization, so
  a one-image gallery cannot say two of one or select an undefined image.
- Thumbnails are native pressed buttons in a named group, rather than claiming
  tabs without panels. Roving tabIndex and RTL ArrowLeft/ArrowRight/Home/End
  focus/navigation support added. Unrelated keys are ignored.
- Manual thumbnail and lightbox navigation reads the current reduced-motion
  preference and asks Embla to jump when appropriate. Hover zoom scaling uses
  motion-safe CSS. Existing fullscreen Modal, labels, empty state and artwork
  priority/sizes are preserved; no actual currentSrc/performance claim is made.
- Section scroll-spy retains visible entries across partial observer callback
  batches, dropping entries that exit. Previously a newly reported lower section
  could replace the highlight although an earlier section remained visible.
  This preserves reported intersection snapshots, not continuous geometry
  measurement; actual long/short-section scrolling still needs browser review.
- BuyBox and StickyMobileBuyBar now require both isAvailable and stock > 0 before
  exposing add/increment purchase controls. The unavailable button is disabled.
  Price display is unchanged; no stock reservation, cart mutation implementation,
  checkout authorization or financial logic was changed.

## Changed paths

- `src/components/product/product-image-gallery.tsx`
- `src/components/product/product-section-tabs.tsx`
- `src/components/product/buy-box.tsx`
- `src/components/product/sticky-mobile-buy-bar.tsx`
- `tests/unit/digikala/product-components.test.tsx`: update thumbnail semantic
  and motion-safe class assertions; no reduced coverage expectations.
- `tests/unit/digikala/pdp-gallery-navigation.test.tsx`: existing variant photo,
  partial observer callbacks, RTL keyboard, clamping, reduced-motion navigation
  and zero-stock desktop/mobile CTA regressions.
- This document and consolidated implementation status.

No schema, SQL, dependencies, new env variables, font, shared price resolver,
payment, stock or cart data writes changed. UI guards do not replace the server's
stock/authorization checks. Zero-stock items already in cart can still be managed
on the cart page; the PDP does not promise further purchases of them.

## Commands and evidence

```sh
npx vitest run tests/unit/digikala/{pdp-gallery-navigation,product-components,variant-purchase,product-detail-extra,storefront-accessibility,header-contract}.test.tsx --coverage '--coverage.include=src/components/product/{product-image-gallery,product-section-tabs,buy-box,sticky-mobile-buy-bar}.tsx'
npx eslint src/components/product/{product-image-gallery,product-section-tabs,buy-box,sticky-mobile-buy-bar}.tsx tests/unit/digikala/{pdp-gallery-navigation,product-components}.test.tsx --no-cache --max-warnings 0
npm run lint
npm run db:generate
npm run typecheck
git diff --check
```

Final stable run: **78 tests / 6 files passed**. All **four changed runtime files
have 100% statements, branches, functions and lines**, with unchanged thresholds
and exclusions. This is scoped coverage, not whole-repository coverage. Final
changed-file ESLint passed with no cache and zero warnings. Diff check passed.
Initial lint issues in new observer-test helpers were fixed without suppression.
No source/test edits followed the final stable run.

Some pre-existing product-detail tests emit React act warnings for asynchronous
review updates despite passing; those logs are not browser validation.

Prisma generation failed on TLS/network access to binaries.prisma.sh; app
typecheck exited 2 with missing generated client and downstream errors. No TLS
bypass, generated stubs or weaker types were used. Full lint result is recorded
below when available. Current-patch full coverage, test typecheck, build, e2e,
browser/visual and measured performance are not claimed.

## Acceptance gates

1. Obtain green current-commit CI: client generation, clean full lint, app/test
   typechecks, build, full coverage and e2e. Prior PR checks are not this patch.
2. Deploy only approved staging per `docs/release-runbook.md`, record exact SHA;
   no schema push is needed. No deployment/configuration change was triggered.
3. Test 360/390/768/1024/1440px, 200% zoom, keyboard, touch, fine-pointer hover,
   screen reader and reduced motion (including changing preference mid-session).
4. Gallery: zero/one/many photos, missing variant photo, new photo, existing photo
   at first/middle/last index, repeated selections, image array replacement and
   lightbox open during changes. Check actual Embla reInit/swipe behavior and
   counter accuracy. Tests use an Embla double and do not prove real swiping.
5. Thumbnail Tab entry, RTL arrows/wrap/Home/End, active pressed state and
   visible focus. Open fullscreen with keyboard, inspect next/previous controls,
   Escape/close, focus trap and focus return. Check viewport/safe-area overlays
   above header, product tabs and fixed mobile buy bar. Focus restoration is not
   signed off merely because the shared Modal traps focus.
6. Confirm motion-safe hover zoom, transform origin, image crop/quality and
   actual request selection/priority on desktop/mobile. No page overflow or
   layout jump; no Lighthouse/LCP/CLS/INP result has been measured here.
7. Section tabs: scroll forward/backward through short and long sections, mixed
   observer batches and page resize. Check sticky offset, active tab and roving
   keyboard behavior, missing/empty sections and real scroll-spy geometry.
8. Purchase/variants: incomplete choices, available stock, zero stock with true
   availability, unavailable variant, count at max, network failure/retry and
   cart navigation. Both desktop/mobile must show correct selected price/image
   and disallow new purchases when not stocked. Server mutation/concurrency and
   financial staging acceptance remain the phase-6 gate, not this UI test.
9. Full PDP design/content/empty/error-state approval and performance baseline
   remain open; no claim that all of phase 4 is accepted.

Rollback: revert the listed files or redeploy the previous known-good release;
no database rollback or destructive command is required.

## Full-lint outcome

Full lint exited 1 with **73 reported errors**. It overlapped the section-tab and
new-test edits and included diagnostics for those intermediate files; final
isolated changed-file `--no-cache` lint passed after the edits. Other diagnostics
include type-aware errors in files depending on missing generated Prisma types.
This does not establish a clean full-project result; require stable-source CI
with a generated client. No lint rules/coverage thresholds were weakened.
No commit/push, PR, deployment, production configuration or data change was
performed in this pass.
