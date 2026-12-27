/**
 * Customer-panel live-test bugs: profile sidebar entries, address
 * province/city labels + row delete, wishlist removal callback.
 */
import { AddressForm } from '@/app/(store)/(routes)/profile/addresses/[addressId]/components/address-form'
import { AddressTable } from '@/app/(store)/(routes)/profile/addresses/components/table'
import { ProfileNavigation } from '@/app/(store)/(routes)/profile/components/profile-navigation'
import { WishlistHeart } from '@/components/product/wishlist-heart'
import { USERS_LIST_SELECT, userSearchWhere } from '@/lib/admin/users'
import { usernameSubtitle } from '@/lib/login-subtitle'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('@/hooks/useAuthentication', () => ({
   useAuthenticated: () => ({ authenticated: true }),
}))
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   return { ...actual, ...(await import('../support/navigation')) }
})

const actor = () => userEvent.setup({ pointerEventsCheck: 0 })

afterEach(() => {
   vi.unstubAllGlobals()
   vi.restoreAllMocks()
})

it('profile sidebar links wishlist and offers logout', () => {
   render(<ProfileNavigation />)
   expect(screen.getByRole('link', { name: 'علاقه‌مندی‌ها' })).toHaveAttribute(
      'href',
      '/wishlist'
   )
   expect(
      screen.getByRole('button', { name: 'خروج از حساب' })
   ).toBeInTheDocument()
})

it('address form labels province before city, no outer city label', () => {
   render(<AddressForm initialData={null} />)
   const province = screen.getByRole('combobox', { name: 'استان' })
   const city = screen.getByRole('combobox', { name: 'شهر' })
   expect(
      province.compareDocumentPosition(city) & Node.DOCUMENT_POSITION_FOLLOWING
   ).toBeTruthy()
   expect(screen.getAllByText('شهر')).toHaveLength(1)
   expect(screen.getAllByText('استان')).toHaveLength(1)
})

it('address row delete confirms, calls API and reports removal', async () => {
   const fetchMock = vi.fn(() => Promise.resolve(Response.json({ ok: true })))
   vi.stubGlobal('fetch', fetchMock)
   const onDeleted = vi.fn()
   render(
      <AddressTable
         data={[
            {
               id: 'a1',
               city: 'تهران',
               address: 'خیابان ولیعصر',
               phone: '09120000000',
               postal: '1234567890',
            },
         ]}
         onDeleted={onDeleted}
      />
   )
   const user = actor()
   await user.click(screen.getByRole('button', { name: 'حذف نشانی' }))
   await user.click(await screen.findByRole('button', { name: /حذف|تأیید/ }))
   await waitFor(() => {
      expect(onDeleted).toHaveBeenCalledWith('a1')
   })
   expect(fetchMock).toHaveBeenCalledWith(
      '/api/addresses/a1',
      expect.objectContaining({ method: 'DELETE' })
   )
})

it('wishlist heart reports confirmed removal', async () => {
   const fetchMock = vi.fn((_url: string, init?: RequestInit) =>
      Promise.resolve(
         Response.json(
            init?.method === 'DELETE' ? { ok: true } : [{ id: 'p1' }]
         )
      )
   )
   vi.stubGlobal('fetch', fetchMock)
   const onWishlistChange = vi.fn()
   render(
      <WishlistHeart
         productId="p1"
         productTitle="جوراب"
         onWishlistChange={onWishlistChange}
      />
   )
   const heart = await screen.findByRole('button', {
      name: /حذف از علاقه‌مندی|علاقه‌مندی‌ها/,
   })
   await waitFor(() => {
      expect(heart).not.toBeDisabled()
   })
   await actor().click(heart)
   await waitFor(() => {
      expect(onWishlistChange).toHaveBeenCalledWith(false)
   })
})

it('users list selects and searches username', () => {
   expect(USERS_LIST_SELECT.username).toBe(true)
   expect(JSON.stringify(userSearchWhere('test.shop'))).toContain('username')
})

it('login subtitle follows the username door', () => {
   const all = {
      emailLoginEnabled: true,
      phoneLoginEnabled: true,
      usernameLoginEnabled: true,
   }
   expect(usernameSubtitle('username', all)).toBe(true)
   expect(usernameSubtitle(undefined, all)).toBe(false)
   expect(
      usernameSubtitle(undefined, {
         emailLoginEnabled: false,
         phoneLoginEnabled: false,
         usernameLoginEnabled: true,
      })
   ).toBe(true)
   expect(
      usernameSubtitle('username', { ...all, usernameLoginEnabled: false })
   ).toBe(false)
})
