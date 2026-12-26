import { SETTINGS_NAV } from '@/lib/admin/settings-nav'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'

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

   it('uses shared primitives for controls throughout the UI, without legacy exceptions', () => {
      const primitiveFiles = new Set([
         'src/components/ui/button.tsx',
         'src/components/ui/button-base.tsx',
         'src/components/ui/control-input.tsx',
         'src/components/ui/control-textarea.tsx',
         'src/components/ui/input.tsx',
         'src/components/ui/select-field.tsx',
         'src/components/ui/textarea.tsx',
         'src/components/admin/ui/button.tsx',
         'src/components/admin/ui/input.tsx',
      ])
      const controls = new Set(['button', 'input', 'select', 'textarea'])
      const offenders: string[] = []
      function visit(node: ts.Node, ast: ts.SourceFile, name: string) {
         if (
            (ts.isJsxOpeningElement(node) ||
               ts.isJsxSelfClosingElement(node)) &&
            ts.isIdentifier(node.tagName) &&
            controls.has(node.tagName.text)
         )
            offenders.push(
               `${name}:${ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1}`
            )
         ts.forEachChild(node, (child) => {
            visit(child, ast, name)
         })
      }
      for (const file of files(fromRoot('src')).filter((file) =>
         file.endsWith('.tsx')
      )) {
         const name = relative(file)
         if (primitiveFiles.has(name)) continue
         const ast = ts.createSourceFile(
            name,
            source(file),
            ts.ScriptTarget.Latest,
            true,
            ts.ScriptKind.TSX
         )
         visit(ast, ast, name)
      }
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
         if (route && route !== 'page.tsx' && route !== 'shortcuts')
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
