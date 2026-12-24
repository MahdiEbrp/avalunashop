# Admin UI contract (phase 0)

Admin surfaces are scoped to `.admin-root`; storefront tokens must not inherit or
redefine the admin palette.

## Surface hierarchy

1. `admin-canvas`: the whole dashboard frame and the space surrounding a page.
2. `admin-page`: the page-level raised surface rendered by `AdminPageSurface`.
3. `card`: content cards/tables, using the existing `--card` tokens.
4. `admin-field`: a control surface inside a card; use the existing `Input`,
   `Select`, and `Textarea` primitives rather than hand-built styling.

`admin-hover` is the shared interactive hover fill. Light and dark values are
scoped to the admin root; text, focus rings, and existing border tokens remain
shared. `AdminPageSurface` accepts only `neutral`, `brand`, or `info` tones and
is installed once by `AdminShell`, so individual routes do not opt in.

## Shared admin primitives

- `AdminPageSurface`: the page plane, radius, and low-elevation shadow.
- `AdminEmptyState`: the single accessible presentation for no-data, no-results,
  error, and restricted states. Translations and recovery actions are passed in.
- `MediaField` and `MediaPicker` are shared admin primitives. The picker browses
  paginated, allowlisted image files in configured Blob/Cloudinary storage; it
  does not delete files or persist a new media record.
- `ExportMenu`: the shared localized action for three server-generated formats:
  comma CSV (UTF-8 BOM), semicolon CSV, and XLSX. Use `createExportRoute` from
  `src/lib/admin/export.ts` for permission checks, rate limits, row caps,
  serialization, and sensitive-export auditing. Never add secrets to columns.
- `SettingsLayout`: grouped, permission-filtered links on desktop and a scrollable
  mobile strip; it does not authorize requests. Each destination retains its guard.

Every new admin empty/list state uses `AdminEmptyState`; page-specific wrappers
may supply translations/actions but must not duplicate its markup. Do not add
raw `<input>` or `<button>` to admin or content files: use the shared controls.
`tests/unit/lib/admin-architecture.test.ts` baselines existing legacy files so
new raw controls fail while migrations away from them remain possible.

Product, category, banner, blog, content, and variant image editors use shared
media controls. The variant editor uses `MediaField` with `showGallery={false}`
in its own matrix cell; there is no separate raw image URL editor.

## Regression checks

- Dashboard shell mounts `.admin-root` and `AdminPageSurface` once.
- Admin tokens have both light and dark scoped definitions and do not alter the
  global storefront values.
- Table empty states call `AdminEmptyState`; local page-specific text/actions
  are adapters only, not copies of layout/accessibility markup.
