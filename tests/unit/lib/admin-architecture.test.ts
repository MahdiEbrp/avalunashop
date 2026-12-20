import { SETTINGS_NAV } from '@/lib/admin/settings-nav'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const ROOT = process.cwd()
const fromRoot = (file: string) => path.join(ROOT, file)

function files(dir: string): string[] {
   // Traversal begins at fixed source directories and follows only their children.
   // eslint-disable-next-line security/detect-non-literal-fs-filename -- This is a repository source-tree test, not a user-supplied path.
   return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const child = path.join(dir, entry.name)
      if (entry.isDirectory()) return files(child)
      return entry.isFile() ? [child] : []
   })
}
function source(file: string): string {
   // eslint-disable-next-line security/detect-non-literal-fs-filename -- All paths are enumerated below fixed repository roots.
   return readFileSync(file, 'utf8')
}
const relative = (file: string) =>
   path.relative(ROOT, file).split(path.sep).join('/')
const admin = files(fromRoot('src/app/admin'))
const adminComponents = files(fromRoot('src/components/admin'))
const content = files(fromRoot('src/components/content'))
const t1Tables = [
   'gateways/page.tsx',
   'shipping/page.tsx',
   'tax/page.tsx',
   'notifications/page.tsx',
   'blogs/page.tsx',
   'contact-inquiries/page.tsx',
   'tickets/components/table.tsx',
   'banners/components/table.tsx',
   'users/components/table.tsx',
].map((file) => fromRoot(`src/app/admin/(dashboard)/${file}`))

/** Existing legacy raw controls: additions require an explicit review, removals do not. */
const LEGACY_RAW_CONTROLS = new Set([
   'src/app/admin/(dashboard)/attributes/components/attribute-form.tsx',
   'src/app/admin/(dashboard)/blogs/blog-editor.tsx',
   'src/app/admin/(dashboard)/blogs/page.tsx',
   'src/app/admin/(dashboard)/categories/components/table.tsx',
   'src/app/admin/(dashboard)/codes/components/code-form.tsx',
   'src/app/admin/(dashboard)/codes/components/table.tsx',
   'src/app/admin/(dashboard)/contact-inquiries/status-form.tsx',
   'src/app/admin/(dashboard)/gateways/components/gateway-form.tsx',
   'src/app/admin/(dashboard)/gateways/page.tsx',
   'src/app/admin/(dashboard)/media/media-library.tsx',
   'src/app/admin/(dashboard)/orders/components/filters.tsx',
   'src/app/admin/(dashboard)/payments/components/filters.tsx',
   'src/app/admin/(dashboard)/products/[productId]/components/product-form.tsx',
   'src/app/admin/(dashboard)/products/[productId]/components/steps/jalali-date-field.tsx',
   'src/app/admin/(dashboard)/products/[productId]/components/steps/option-chips.tsx',
   'src/app/admin/(dashboard)/products/[productId]/components/steps/step-specs.tsx',
   'src/app/admin/(dashboard)/products/[productId]/components/steps/variant-axes.tsx',
   'src/app/admin/(dashboard)/products/components/filters.tsx',
   'src/app/admin/(dashboard)/settings/components/auth-policy-form.tsx',
   'src/app/admin/(dashboard)/settings/components/settings-table.tsx',
   'src/app/admin/(dashboard)/shipping/components/carrier-mappings.tsx',
   'src/app/admin/(dashboard)/shipping/components/shipping-form.tsx',
   'src/app/admin/(dashboard)/shipping/page.tsx',
   'src/app/admin/(dashboard)/tax/components/tax-form.tsx',
   'src/app/admin/(dashboard)/tax/page.tsx',
   'src/app/admin/(dashboard)/users/[userId]/components/access-panel.tsx',
   'src/app/admin/(dashboard)/users/components/table.tsx',
   'src/app/admin/login/components/user-auth-form.tsx',
   'src/components/content/contact-inquiry-form.tsx',
   'src/components/content/content-settings-form.tsx',
   'src/components/content/editable-pages-editor.tsx',
   'src/components/content/home-sections-editor.tsx',
   'src/components/content/link-picker.tsx',
])

describe('admin architecture', () => {
   it('keeps empty states on the shared primitive', () => {
      for (const file of [...admin, ...adminComponents]) {
         if (!file.endsWith('.tsx')) continue
         const body = source(file)
         expect(body, relative(file)).not.toMatch(/function EmptyState\b/)
         for (const match of body.matchAll(
            /function AdminTableEmptyState\b/g
         )) {
            const rest = body.slice(match.index, match.index + 1000)
            expect(rest, relative(file)).toMatch(/<AdminEmptyState\b/)
         }
      }
      for (const file of t1Tables) {
         expect(source(file), relative(file)).toContain('AdminEmptyState')
      }
   })

   it('defines csvCell only in the CSV library', () => {
      const definitions = files(fromRoot('src'))
         .filter((file) => /\.tsx?$/.test(file))
         .flatMap((file) =>
            [
               ...source(file).matchAll(
                  /\b(?:function|const|let|var)\s+csvCell\b/g
               ),
            ].map(() => relative(file))
         )
      expect(definitions).toEqual(['src/lib/csv.ts'])
   })

   it('does not introduce raw inputs or buttons outside the reviewed legacy list', () => {
      const offenders = [...admin, ...content]
         .filter(
            (file) =>
               file.endsWith('.tsx') && /<(?:input|button)\b/.test(source(file))
         )
         .map((file) => relative(file))
         .filter((file) => !LEGACY_RAW_CONTROLS.has(file))
      expect(offenders).toEqual([])
   })

   it('registers every settings page and builds every admin export with the shared handler', () => {
      const hrefs = SETTINGS_NAV.flatMap((group) =>
         group.items.map((item) => item.href)
      )
      for (const file of admin.filter(
         (file) => file.endsWith('/page.tsx') && file.includes('/settings/')
      )) {
         const route = relative(file)
            .split('/settings/', 2)[1]
            ?.replace('/page.tsx', '')
         if (route && route !== 'page.tsx')
            expect(hrefs, route).toContain(`/admin/settings/${route}`)
      }
      const exportRoutes = files(fromRoot('src/app/api/admin')).filter((file) =>
         file.endsWith('/export/route.ts')
      )
      expect(exportRoutes.length).toBeGreaterThan(0)
      for (const file of exportRoutes) {
         const body = source(file)
         const direct = /export const GET = createExportRoute[<(]/
         // Media validates query parameters before delegating to the shared handler.
         const delegated =
            /const handler = createExportRoute[<(]/.test(body) &&
            /export async function GET\b[\s\S]*?return handler\(req\)/.test(
               body
            )
         expect(direct.test(body) || delegated, relative(file)).toBe(true)
      }
   })
})
