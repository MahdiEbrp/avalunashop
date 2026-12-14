import { ProductDeleteAction } from '@/app/admin/(dashboard)/products/components/product-delete-action'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { toast } from 'react-hot-toast'

import { routerMock } from '../support/navigation'

vi.mock('next/navigation', async () => {
   const navigation = await import('../support/navigation')
   return { ...navigation, useRouter: () => routerMock }
})
vi.mock('react-hot-toast', () => ({
   toast: { success: vi.fn(), error: vi.fn() },
}))

beforeEach(() => {
   vi.clearAllMocks()
})

it('only permanently deletes after explicit confirmation, then refreshes', async () => {
   const fetch = vi.fn().mockResolvedValue(Response.json({ deleted: true }))
   vi.stubGlobal('fetch', fetch)
   const user = userEvent.setup()
   render(<ProductDeleteAction id="p1" />)
   await user.click(screen.getByRole('button', { name: 'حذف کامل محصول' }))
   expect(fetch).not.toHaveBeenCalled()
   await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
         name: 'حذف کامل محصول',
      })
   )
   await waitFor(() => {
      expect(routerMock.refresh).toHaveBeenCalled()
   })
   expect(fetch).toHaveBeenCalledWith('/api/admin/products/p1?permanent=1', {
      method: 'DELETE',
   })
})

it('explains why order history prevents permanent deletion without claiming success', async () => {
   vi.stubGlobal(
      'fetch',
      vi
         .fn()
         .mockResolvedValue(
            Response.json({ message: 'PRODUCT_HAS_ORDERS' }, { status: 409 })
         )
   )
   const user = userEvent.setup()
   render(<ProductDeleteAction id="p1" />)
   await user.click(screen.getByRole('button', { name: 'حذف کامل محصول' }))
   await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
         name: 'حذف کامل محصول',
      })
   )
   await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
         expect.stringContaining('سابقه سفارش')
      )
   })
   expect(toast.success).not.toHaveBeenCalled()
   expect(routerMock.refresh).not.toHaveBeenCalled()
})

it.each(['server', 'network'] as const)('keeps the dialog open and allows retry after a %s failure', async (failure) => {
   const fetch = vi.fn()
   if (failure === 'server') fetch.mockResolvedValue(new Response(null, { status: 500 }))
   else fetch.mockRejectedValue(new Error('offline'))
   vi.stubGlobal('fetch', fetch)
   const user = userEvent.setup()
   render(<ProductDeleteAction id="p1" />)
   await user.click(screen.getByRole('button', { name: 'حذف کامل محصول' }))
   await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'حذف کامل محصول' }))
   await waitFor(() => { expect(toast.error).toHaveBeenCalled(); })
   expect(toast.success).not.toHaveBeenCalled()
   expect(routerMock.refresh).not.toHaveBeenCalled()
   expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'حذف کامل محصول' })).not.toBeDisabled()
})
