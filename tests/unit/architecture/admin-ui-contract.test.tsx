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
})
