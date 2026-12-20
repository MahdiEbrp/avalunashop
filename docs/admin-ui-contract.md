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
- `ExportMenu`: the shared localized action for server-generated exports.
- `SettingsLayout`: grouped, permission-filtered links on desktop and a scrollable
  mobile strip; it does not authorize requests. Each destination retains its guard.

Raw controls in legacy pages are not removed by the visual foundation. Product,
category, banner, blog, and content image fields now share the media controls;
the variant image URL remains available beside its library picker. Phase 5 will
standardize the remaining action layouts.

## Regression checks

- Dashboard shell mounts `.admin-root` and `AdminPageSurface` once.
- Admin tokens have both light and dark scoped definitions and do not alter the
  global storefront values.
- Table empty states call `AdminEmptyState`; local page-specific text/actions
  are adapters only, not copies of layout/accessibility markup.
