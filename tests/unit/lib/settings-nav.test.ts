import { SETTINGS_NAV, visibleSettingsNav } from '@/lib/admin/settings-nav'
import { readdirSync } from 'node:fs'
import path from 'node:path'

const settingsRoot = path.join(
   process.cwd(),
   'src/app/admin/(dashboard)/settings'
)
function pages(dir: string): string[] {
   // The directory comes only from the fixed settingsRoot and its discovered children.
   // eslint-disable-next-line security/detect-non-literal-fs-filename -- Traversal starts at the fixed settings directory and visits only its child paths.
   return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const childPath = path.join(dir, entry.name)
      if (entry.isDirectory()) return pages(childPath)
      return entry.name === 'page.tsx' ? [childPath] : []
   })
}

it('links every settings subpage from the shared navigation', () => {
   const hrefs = SETTINGS_NAV.flatMap((group) =>
      group.items.map((item) => item.href)
   )
   expect(new Set(hrefs).size).toBe(hrefs.length)
   for (const page of pages(settingsRoot)) {
      const route = path.relative(settingsRoot, page).replace('/page.tsx', '')
      if (route !== 'page.tsx' && route !== 'shortcuts')
         expect(hrefs, `missing settings link: ${route}`).toContain(
            `/admin/settings/${route}`
         )
   }
})

it('hides owner-only content and settings writers from ordinary readers', () => {
   const owner = visibleSettingsNav(['owner'])
   expect(owner).toHaveLength(4)
   const admin = visibleSettingsNav(['admin'])
   expect(
      admin.flatMap((group) => group.items.map((item) => item.href))
   ).not.toContain('/admin/settings/content')
   const guest = visibleSettingsNav([])
   expect(guest).toEqual([])
})
