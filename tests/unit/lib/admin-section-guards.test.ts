import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

/**
 * Every admin page sits behind a section gate.
 *
 * The hole this pins shut: admin pages rendered Prisma data with no section
 * check, so any staff token could read any section by direct URL. The fix
 * guards each section in its `layout.tsx`; this test enumerates the pages on
 * disk so a new section — or a page added outside the guarded sections —
 * fails here until someone decides which section it belongs to. Deny by
 * default, in the test as in the matrix.
 */

const ROOT = process.cwd()
const DASHBOARD = path.join(ROOT, 'src/app/admin/(dashboard)')

function files(dir: string): string[] {
   // Traversal begins at a fixed source directory and follows only its children.
   // eslint-disable-next-line security/detect-non-literal-fs-filename -- Repository source-tree test, not a user-supplied path.
   return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const child = path.join(dir, entry.name)
      if (entry.isDirectory()) return files(child)
      return entry.isFile() ? [child] : []
   })
}

function source(file: string): string {
   // eslint-disable-next-line security/detect-non-literal-fs-filename -- Paths are enumerated below a fixed repository root.
   return readFileSync(file, 'utf8')
}

const relative = (file: string) =>
   path.relative(DASHBOARD, file).split(path.sep).join('/')

/** Route directory → the matrix section its layout must require. */
const SECTION_LAYOUTS: Record<string, string> = {
   attributes: 'attributes',
   'attributes/groups': 'attribute-groups',
   banners: 'banners',
   blogs: 'blogs',
   brands: 'brands',
   categories: 'categories',
   codes: 'codes',
   'contact-inquiries': 'contact-inquiries',
   gateways: 'payment-providers',
   media: 'media',
   /* Captured SMS/email bodies include login codes; there is no
      notifications section in the matrix, so this is settings-grade data. */
   notifications: 'settings',
   orders: 'orders',
   payments: 'payments',
   products: 'products',
   shipping: 'shipping-methods',
   tax: 'tax-rates',
   tickets: 'tickets',
   users: 'users',
}

/**
 * Pages with no section layout, and the guard each carries itself:
 * the dashboard home and the settings hub admit any live staff account and
 * narrow their data per section; the settings subpages are primary-admin
 * screens with their own checks.
 */
const SELF_GUARDED_PAGES: Record<string, RegExp> = {
   '(index)/page.tsx': /requireAdminPageActor\(\)/,
   'settings/page.tsx': /requireAdminPageActor\(\)/,
   'settings/advanced/page.tsx': /hasPermission\(|isPrimaryAdministrator\(/,
   'settings/auth/page.tsx': /hasPermission\(|isPrimaryAdministrator\(/,
   'settings/category-menu/page.tsx': /isPrimaryAdministrator\(/,
   'settings/content/page.tsx': /isPrimaryAdministrator\(/,
   'settings/shortcuts/page.tsx': /isPrimaryAdministrator\(/,
}

describe('admin section page guards', () => {
   it('guards every mapped section in its layout', () => {
      for (const [route, section] of Object.entries(SECTION_LAYOUTS)) {
         const layout = path.join(DASHBOARD, route, 'layout.tsx')
         expect(source(layout), `${route}/layout.tsx`).toContain(
            `requireAdminPagePermission('${section}')`
         )
      }
   })

   it('leaves no admin page outside a guarded section', () => {
      const pages = files(DASHBOARD)
         .filter((file) => file.endsWith('/page.tsx'))
         .map((file) => relative(file))

      expect(pages.length).toBeGreaterThan(0)
      for (const page of pages) {
         if (page in SELF_GUARDED_PAGES) continue
         const [segment] = page.split('/')
         expect(
            segment in SECTION_LAYOUTS,
            `${page} is not under a guarded section layout; add it to SECTION_LAYOUTS with its layout, or to SELF_GUARDED_PAGES with its own guard`
         ).toBe(true)
      }
   })

   it('keeps the self-guarded pages guarded', () => {
      for (const [page, guard] of Object.entries(SELF_GUARDED_PAGES)) {
         expect(source(path.join(DASHBOARD, page)), page).toMatch(guard)
      }
   })
})
