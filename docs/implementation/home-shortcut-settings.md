# Persisted category shortcut settings

## Delivered scope

Primary administrators can open **Settings → Manage homepage category shortcuts** at `/admin/settings/shortcuts` to select an explicit icon, choose ordering, or hide a homepage shortcut. The page includes a live visual preview and a reset-to-defaults action that requires an explicit save. Editing uses existing admin UI primitives and Persian translations. Save errors preserve local changes and permit retry; controls lock during a pending save.

This changes only the homepage shortcut rail, not category activation, navigation artwork, category-grid artwork, catalog filtering, or products. An explicitly selected shortcut icon replaces that shortcut's image only. Automatic mode retains safe category artwork and the existing monogram fallback.

## Persistence and permissions

- No Prisma schema change or SQL/migration was added.
- Settings use one existing `AppSetting` row, key `storefront-category-shortcuts`, kind `Setting`, group `storefront`, with the actor id and value-update timestamp. No settings row was written to a real database during this implementation.
- Both direct page access and `PUT /api/admin/settings/shortcuts` independently require the existing primary-administrator/settings-write role check. An ordinary admin is refused. The new API stays under the existing protected admin prefix.
- The API validates a strict array of at most 200 unique category ids, allowlisted icon ids, boolean visibility, and integer order in 0–100,000. It verifies ids still belong to active root categories. Arbitrary URLs and extra fields are not accepted.
- Only overrides are persisted. Reset-and-save writes `[]`, restoring inheritance from category artwork and ordering, including later category-order changes. Save invalidates `/` and the editor path.
- The editor shows the first 200 active roots in stable category order. Roots without published products can be configured, but are not made eligible for storefront display by this configuration.

## Storefront rules

The homepage takes eligible roots from the existing shared active-category tree/subtree-count loader, applies overrides, then limits to ten shortcuts. Hidden entries are filtered before the limit, and configuration may promote eligible roots outside the category grid's first twelve. Missing/removed/ineligible ids do not create links. Equal shortcut order preserves the shared tree's category order; absent overrides inherit category order.

A missing/disabled settings row inherits defaults. Malformed settings or a read outage fall back to defaults on the storefront; the administration reader instead throws on malformed/unreadable active data so the editor does not silently overwrite unknown stored settings. The preview is explicitly labeled as appearance/order only: unlike the actual homepage, it does not test the published-product eligibility condition and displays no invented product counts.

## Local verification

- **80 tests across nine targeted files passed**: new model/loader/API and editor/page tests, homepage/settings pages, permission matrix, existing homepage/category artwork/discovery and real category SQL fixture.
- **100% statements, branches, functions, and lines for five selected new production modules**: pure shortcut helper/schema, settings reader, PUT route, admin page and editor. This is not full-repository coverage; no thresholds or ignores were weakened.
- Tests include duplicate/invalid/icon/size rejection, stale category rejection, owner-only writes/reads, default/failure handling, persisted override rendering on the actual homepage, untouched category-grid artwork, reset-to-inherited defaults, and save failure/retry/loading behavior.
- The API and settings reader use Prisma mocks in these tests. The existing category SQL test executes in PGlite, but is not an AppSetting persistence integration test.
- Application/test TypeScript and changed-file ESLint passed; full repository lint was attempted and stopped for runtime cost before completion. No full-lint success is claimed.

## Remaining acceptance gates

Use a disposable/staging database and test administrator to verify create/save/reload/reset round trips against real AppSetting storage; confirm permission rejection with a non-primary admin and invalidation on a subsequent homepage visit. Browser-check the owner editor, select controls, preview, errors and RTL/mobile layout. Test more than ten eligible roots, all hidden, empty roots, a later category reorder, and a deleted/deactivated category. The small-screen editor supports at most 200 active roots, not a paginated all-category configuration tool.

No real settings/data writes, production schema changes, live orders/payments/OTP, deployment, production build, full-repository test run, or browser/staging acceptance was performed in this slice.
