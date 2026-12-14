# Phase 2 increment — mobile banner artwork

Status: implemented with targeted tests; real-browser/performance acceptance open.

## Audit and changes

Banner.mobileImage already exists and is editable in admin. Homepage data did
not select/map it, so phones always received desktop artwork. Read the installed
Next Image documentation's getImageProps/art-direction guidance before editing.

Changed files in this increment:
- `src/app/(store)/(routes)/page.tsx`: select existing mobileImage and pass it
  through to hero and promo view models; no extra database request.
- `src/types/home.ts`: optional nullable mobileImage on HeroBanner/PromoBanner,
  keeping existing callers and desktop-only records compatible.
- `src/components/home/banner-image.tsx` (new): shared picture/source rendering
  using Next getImageProps for optimized mobile srcset below 640px and one Next
  Image fallback for desktop. Missing/empty/identical mobile art uses desktop.
- `src/components/home/hero-slider.tsx`: use the shared component; first hero
  image is eager with high fetch priority, later slides remain lazy. Replace
  the old desktop-only priority/preload with browser-selected picture loading
  so a desktop preload does not compete with the mobile source. Actual network
  selection still requires browser validation.
- `src/components/home/promo-banner-grid.tsx`: same art direction, lazy loading.
- `tests/unit/digikala/banner-image.test.tsx` (new): optimized source, fallback
  cases, single img, loading/priority/sizes and no forced image preload.
- `tests/unit/pages/storefront-homepage.test.tsx`: mobile source propagated to
  both hero and promo links from a real-shaped mocked banner row.
- This document.

No generated artwork, dependency, schema/SQL, financial logic, font, RTL or
campaign data changes. Existing parent aspect ratios remain reserved, with
object-cover behavior retained. Cropping/art suitability needs visual review;
this is not a claim of improved measured LCP or CLS.

Earlier hero-motion and safe-link changes remain on this same branch. Their
exact file lists and acceptance gates are recorded in `storefront-hero-motion.md`
and `storefront-banner-links.md`.

## Commands and evidence

```sh
npx vitest run tests/unit/digikala/banner-image.test.tsx tests/unit/digikala/hero-motion.test.tsx tests/unit/digikala/home-components.test.tsx tests/unit/pages/storefront-homepage.test.tsx tests/unit/lib/banner-link.test.ts --coverage --coverage.include=src/components/home/banner-image.tsx --coverage.include=src/components/home/hero-slider.tsx --coverage.include=src/lib/banner-link.ts
npx eslint src/components/home/{banner-image,hero-slider,promo-banner-grid}.tsx src/lib/banner-link.ts 'src/app/(store)/(routes)/page.tsx' src/types/home.ts tests/unit/digikala/{banner-image,hero-motion}.test.tsx tests/unit/lib/banner-link.test.ts tests/unit/pages/storefront-homepage.test.tsx --max-warnings 0
git diff --check
```

**49 tests / 5 files passed**. All three selected source files (banner image,
hero slider, banner URL resolver) have 100% statements/branches/functions/lines.
Scoped coverage is not the full-repository gate. Changed-file lint passed with
zero warnings. Initial integration assertion accidentally applied to brand
links too; corrected to assert mobile sources only inside banner links.

No new generation/typecheck/build/full lint/full coverage run in this follow-on
increment. Earlier on the same branch, Prisma generation failed downloading its
engine over TLS; local typecheck/build failed with missing generated client.
Those gates require CI with working generation. Prior PR #141's checks are now
all green including e2e; they do not verify this uncommitted patch.
No browser screenshot, network waterfall, Lighthouse or field metric captured.

## Deployment, security and rollback

Follow `docs/release-runbook.md`; obtain passing CI and staging checks for this
branch. There is no database write/migration or rollback operation required.
Images still use the existing Next image optimizer and configured media hosts;
no new upload path or URL-source policy is introduced.

On staging with distinct admin desktop/mobile artwork, verify at 360/390/639px
that the mobile source is chosen, and at 640/768/1024/1440px that desktop is
chosen. Inspect currentSrc and the network panel on a cold load: no duplicate
CSS-hidden image and no forced desktop-only preload. Check first slide priority,
lazy later slides/promos, stable reserved layout, acceptable crops, fallback
without mobile artwork, alt text, safe destinations and pause/reduced-motion
behavior. Recheck after admin save/cache revalidation. Compare performance to a
recorded baseline before making any optimization claim.

Rollback: revert this increment's listed files or redeploy the previous
known-good deployment. If rolling back this entire branch, include the earlier
hero-motion and banner-link files documented separately. Stored mobile images
remain untouched and simply stop being consumed by the previous version.
