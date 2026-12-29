import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

/**
 * Every admin page sits behind a section gate.
 *
 * The hole this pins shut: admin pages rendered Prisma data with no section
 * check, so any staff token could read any section by direct URL. The fix
 * guards each page before it queries, with the section `layout.tsx` as a
 * second layer — a layout alone is not enough, because Next renders layout
 * and page in parallel and the page's data streams into the payload behind
 * the layout's 404. This test enumerates the pages on disk so a new page
 * fails here until someone decides which section it belongs to and guards
 * it. Deny by default, in the test as in the matrix.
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
   stories: 'stories',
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
   seo: 'seo',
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
   /* «حساب من»: any live staff account, and it only ever reads its own row. */
   'account/page.tsx': /requireAdminPageActor\(\)/,
   /* No section layout of its own; it is an orders screen. */
   'order-notifications/page.tsx': /requireAdminPagePermission\('orders'/,
   'settings/page.tsx': /requireAdminPageActor\(\)/,
   'settings/advanced/page.tsx':
      /requireAdminPagePermission\(\s*CONTRACT_SETTINGS/,
   'settings/auth/page.tsx': /requireAdminPagePermission\(\s*CONTRACT_SETTINGS/,
   'settings/email-sms/page.tsx':
      /requireAdminPagePermission\(\s*CONTRACT_SETTINGS/,
   'settings/invoice/page.tsx':
      /requireAdminPagePermission\(\s*CONTRACT_SETTINGS/,
   'settings/category-menu/page.tsx': /isPrimaryAdministrator\(/,
   'settings/content/page.tsx': /isPrimaryAdministrator\(/,
   'settings/shortcuts/page.tsx': /isPrimaryAdministrator\(/,
   /* Keeps its inline alert instead of a 404, but the actor is live-checked. */
   'media/page.tsx': /adminPageActor\(\)/,
}

/**
 * Client pages render no server data — their lists come from the guarded
 * admin APIs — so the section layout is their page-level gate.
 */
const CLIENT_PAGES = new Set([
   'gateways/page.tsx',
   'shipping/page.tsx',
   'tax/page.tsx',
])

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

   it('guards every server page in the page itself, before it queries', () => {
      /* The layout cannot do this alone: layout and page render in
         parallel, so page data would stream behind the layout's 404. */
      const pages = files(DASHBOARD)
         .filter((file) => file.endsWith('/page.tsx'))
         .map((file) => relative(file))

      for (const page of pages) {
         if (page in SELF_GUARDED_PAGES || CLIENT_PAGES.has(page)) continue
         const [segment] = page.split('/')
         const section = page.startsWith('attributes/groups/')
            ? 'attribute-groups'
            : SECTION_LAYOUTS[segment]
         const text = source(path.join(DASHBOARD, page))
         /* Some pages name the section in a CONTRACT_* / *_SECTION constant
            because the hardcodes lint rule covers them; either form pins
            the section, as long as that constant is what the guard reads. */
         const guarded =
            text.includes(`requireAdminPagePermission('${section}')`) ||
            (text.includes(`= '${section}' as const`) &&
               /requireAdminPagePermission\([A-Z][A-Z_]*\b/.test(text))
         expect(
            guarded,
            `${page} must call requireAdminPagePermission for '${section}' before querying`
         ).toBe(true)
      }
   })

   it('keeps the self-guarded pages guarded', () => {
      for (const [page, guard] of Object.entries(SELF_GUARDED_PAGES)) {
         expect(source(path.join(DASHBOARD, page)), page).toMatch(guard)
      }
   })
})
