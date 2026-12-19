# Category artwork and catalogue coverage follow-up

Base: `c5940edc05f8b5c4def89e276914807b35fefca8` (PR #158).

## Implemented

- Expose the existing `Category.image` field in the standard category form using the existing ImageUpload component. New selections, replacements, preservation while editing other fields and explicit removal (`null`) flow through the existing POST/PATCH routes and their media allowlist/permission checks.
- Use the same media URL schema in the form. Server validation remains authoritative when clients bypass the form.
- Remove the positional phone/laptop/etc. icon cycle from category-derived homepage shortcuts. Prefer actual category artwork; absent artwork uses the category initial, not an unrelated icon. Existing explicitly supplied curated icons remain supported and cannot resolve inherited object-prototype keys.
- Share decorative artwork rendering between shortcuts and category tiles. It rejects unsafe legacy URLs before invoking the image loader, uses responsive `next/image` sizes, and falls back to a Unicode grapheme initial. Adjacent category link text supplies the accessible name, so artwork has an empty alt rather than duplicate narration.
- Use stable category ids for homepage shortcut/tile links, compatible with the listing resolver from PR #158.
- No schema, dependency, payment, shipping, deployment or production-data changes.

## Previous CI failure addressed locally

Main run `49757802963` completed server tests, client tests and lint successfully, but its quality job failed the 100% coverage gate. GitHub annotations identified the mega menu, responsive filters and listing filters. Detailed archived logs could not be downloaded in this environment; annotations and local coverage were used instead.

- Test ArrowDown keyboard opening, ignored keys and Escape cancellation with a pending hover-close timer.
- Exercise the no-product-preview branch and the server-rendered inline filter fallback before hydration.
- Remove the now-unreferenced `filterBadge` function left over from the deleted duplicate mobile filter panel. No coverage threshold/exclusion was weakened.

## Executed locally

- **168 tests passed across 11 files** in the final combined run.
- **100% statements, branches, functions and lines** for the eight explicitly selected production modules: category mega menu; responsive, listing and catalogue filters; category form; shared category artwork; category grid; shortcut icons.
- Application and test TypeScript checks passed.
- ESLint for all changed/new TypeScript files passed without warnings; `git diff --check` passed.

Coverage invocation:

```sh
npx vitest run \
  tests/unit/digikala/{category-tree-navigation,layout-components,category-artwork,home-components}.test.tsx \
  tests/unit/pages/products-{category-tree,brand,facets,search}.test.tsx \
  tests/unit/pages/storefront-homepage.test.tsx \
  tests/unit/forms/{category-artwork,admin-forms}.test.tsx \
  --coverage \
  --coverage.include='**/{category-mega-menu,responsive-filters,listing-filters,catalog-filters,category-artwork,category-form,category-grid,shortcut-icons}.tsx'
```

The include option scopes this local diagnostic only; repository coverage configuration is unchanged. This is not a full-repository coverage result or a new green CI run.

## Remaining gates and scope

- Form-to-route tests use a simulated uploader callback and mocked database, while exercising the real form, permission gate and route validation. Existing ImageUpload tests separately exercise its storage integration behavior. No real storage upload or browser/database persistence acceptance was performed here.
- No full-repository lint, full-suite coverage or browser light/dark/mobile visual acceptance was run in this follow-up. Current branch has not been pushed or deployed.
- **Follow-up audit against the current checkout:** the former follow-up list is stale. Category icons persist in the shared content document (`contentSchema.categoryIcons`) and are editable through the owner CMS; category `isActive` and `sortOrder` drive which shortcuts appear and their ordering; `CategoryArtwork` is reused for homepage tiles and shortcuts, and `CategoryLabel` carries the same image/icon artwork into desktop and mobile category navigation. These are implementation observations, not a new browser acceptance. Verify current source in `src/lib/content-schema.ts`, `src/components/content/content-settings-form.tsx`, `src/app/(store)/(routes)/page.tsx`, `src/app/(store)/layout.tsx`, and `src/components/layout/category-label.tsx`.
