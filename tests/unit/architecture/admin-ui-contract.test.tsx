import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { AdminPageSurface } from '@/components/admin/shared/page-surface'
import { fireEvent, render, screen } from '@testing-library/react'
import { SearchXIcon } from 'lucide-react'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

const readRepoFile = (relativePath: string) => {
   // eslint-disable-next-line security/detect-non-literal-fs-filename -- callers pass fixed repository paths in this contract test
   return readFileSync(path.join(process.cwd(), relativePath), 'utf8')
}

describe('admin UI architecture contract', () => {
   it('mounts a single scoped admin page surface from the dashboard shell', () => {
      const shell = readRepoFile('src/app/admin/(dashboard)/shell.tsx')
      const css = readRepoFile('src/app/globals.css')
      expect(shell).toContain('className="admin-root')
      expect(shell).toContain('<AdminPageSurface')
      expect(css).toContain('.admin-root {')
      expect(css).toContain('.dark .admin-root {')
      expect(css).toContain('--admin-canvas:')
      expect(css).toContain('--admin-page:')
      expect(css).toContain('--admin-field:')
      expect(css).toContain('--admin-hover:')
   })

   it('uses shared empty-state structure and exposes its recovery action accessibly', () => {
      const action = vi.fn()
      render(
         <AdminPageSurface tone="brand">
            <AdminEmptyState
               icon={SearchXIcon}
               title="نتیجه‌ای پیدا نشد"
               description="فیلترها را تغییر دهید."
               variant="no-results"
               action={<button onClick={action}>پاک‌کردن فیلترها</button>}
            />
         </AdminPageSurface>
      )
      expect(screen.getByRole('status')).toHaveTextContent('نتیجه‌ای پیدا نشد')
      expect(
         screen.getByRole('button', { name: 'پاک‌کردن فیلترها' })
      ).toBeVisible()
      fireEvent.click(screen.getByRole('button', { name: 'پاک‌کردن فیلترها' }))
      expect(action).toHaveBeenCalledOnce()
      expect(
         document.querySelector('[data-admin-page-tone="brand"]')
      ).toBeInTheDocument()
   })

   it('replaces the seven duplicated table empty-state layouts with the shared component', () => {
      const tables = [
         'orders',
         'categories',
         'brands',
         'attributes',
         'products',
         'payments',
         'codes',
      ]
      for (const table of tables) {
         const source = readRepoFile(
            `src/app/admin/(dashboard)/${table}/components/table.tsx`
         )
         expect(source).toContain('AdminEmptyState')
         expect(source).not.toMatch(/function\s+EmptyState\s*\(/)
      }
   })

   it('uses the shared accessible empty state for the nine remaining admin lists', () => {
      const lists = [
         'gateways/page.tsx',
         'shipping/page.tsx',
         'tax/page.tsx',
         'notifications/page.tsx',
         'blogs/page.tsx',
         'contact-inquiries/page.tsx',
         'tickets/components/table.tsx',
         'banners/components/table.tsx',
         'users/components/table.tsx',
      ]
      for (const file of lists) {
         const source = readRepoFile(`src/app/admin/(dashboard)/${file}`)
         expect(source).toContain('AdminEmptyState')
         expect(source).toContain('<AdminEmptyState')
         expect(source).not.toMatch(/function\s+EmptyState\s*\(/)
         expect(source).not.toContain('border border-dashed')
      }
   })

   it('routes media through the shared picker and keeps the library in navigation and command search', () => {
      const mediaForms = [
         'src/app/admin/(dashboard)/banners/components/banner-form-fields.tsx',
         'src/app/admin/(dashboard)/blogs/blog-editor.tsx',
         'src/app/admin/(dashboard)/brands/[brandId]/components/brand-form.tsx',
         'src/app/admin/(dashboard)/categories/[categoryId]/components/category-form.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/step-media.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/variant-matrix.tsx',
      ]
      for (const file of mediaForms) {
         const source = readRepoFile(file)
         expect(source).toContain('MediaField')
         expect(source).not.toMatch(/type=[{]?["']url["']\}?/)
      }

      const nav = readRepoFile('src/components/admin/nav-routes.ts')
      const palette = readRepoFile('src/components/admin/command-palette.tsx')
      expect(nav).toContain("href: '/admin/media'")
      expect(palette).toContain("from './nav-routes'")
      expect(palette).toContain('ADMIN_NAV_ROUTES')
   })

   it('exports media using the active server-side filters', () => {
      const library = readRepoFile(
         'src/app/admin/(dashboard)/media/media-library.tsx'
      )
      expect(library).toContain('<ExportMenu')
      expect(library).toContain('endpoint="/api/admin/media/export"')
      expect(library).toContain('filename="media-library.csv"')
      expect(library).toContain('params={exportParams}')
      /* The export carries every active server-side filter: source, search,
         folder, type, usage and the deleted-included toggle. */
      expect(library).toContain("source: source === 'all' ? undefined : source")
      expect(library).toContain('usage: usageFilter || undefined')
      expect(library).toContain("deleted: showDeleted ? 'include' : undefined")
      expect(library).toContain(
         'String(BYTES_PER_KIBIBYTE * BYTES_PER_KIBIBYTE)'
      )
   })
})
