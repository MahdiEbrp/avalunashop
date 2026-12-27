import { UserForm } from '@/app/(store)/(routes)/profile/edit/components/user-form'
import EditProfilePage from '@/app/(store)/(routes)/profile/edit/page'
import ProfileLayout from '@/app/(store)/(routes)/profile/layout'
import ProfilePage from '@/app/(store)/(routes)/profile/page'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { usePathname } from '../support/navigation'

const auth = vi.hoisted(() => ({ authenticated: true }))
vi.mock('@/hooks/useAuthentication', () => ({ useAuthenticated: () => auth }))
vi.mock('next/navigation', () => import('../support/navigation'))
vi.mock('react-hot-toast', () => ({
   toast: { success: vi.fn(), error: vi.fn() },
}))

const user = { name: 'Ada', email: 'a@example.test', phone: null }
const policy = {
   loginEnabled: true,
   signupEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   usernameLoginEnabled: true,
   authBlockedMessage: 'بسته',
}
beforeEach(() => {
   auth.authenticated = true
   vi.mocked(usePathname).mockReturnValue('/profile/edit')
})
afterEach(() => vi.unstubAllGlobals())

it('routes the account entry to the edit screen and marks nested desktop navigation correctly', () => {
   expect(() => {
      ProfilePage()
   }).toThrow('NEXT_REDIRECT:/profile/edit')
   vi.mocked(usePathname).mockReturnValue('/profile/orders/order-1')
   render(
      <ProfileLayout>
         <p>Account content</p>
      </ProfileLayout>
   )
   expect(
      screen.getByRole('navigation', { name: 'بخش‌های حساب کاربری' })
   ).toBeInTheDocument()
   expect(screen.getByRole('link', { name: 'سفارش‌ها' })).toHaveAttribute(
      'aria-current',
      'page'
   )
   expect(
      screen.getByRole('link', { name: 'ویرایش پروفایل' })
   ).not.toHaveAttribute('aria-current')
})

it('offers login instead of a permanent spinner to signed-out users and never fetches', () => {
   auth.authenticated = false
   const fetch = vi.fn()
   vi.stubGlobal('fetch', fetch)
   render(<EditProfilePage />)
   expect(
      screen.getByRole('link', { name: 'برای ادامه وارد حساب شوید' })
   ).toHaveAttribute('href', '/login')
   expect(screen.queryByRole('status')).not.toBeInTheDocument()
   expect(fetch).not.toHaveBeenCalled()
})

it.each([401, 403, 500])(
   'handles HTTP %s without rendering the error JSON as user data and supports retry',
   async (status) => {
      const fetch = vi
         .fn()
         .mockResolvedValueOnce(
            Response.json({ message: 'not a user' }, { status })
         )
         .mockResolvedValueOnce(Response.json(user))
         /* The username/password section reads the auth policy once the
            profile has loaded. */
         .mockResolvedValueOnce(Response.json(policy))
      vi.stubGlobal('fetch', fetch)
      render(<EditProfilePage />)
      expect(screen.getByRole('status')).toHaveAccessibleName(
         'در حال دریافت اطلاعات حساب'
      )
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'دریافت اطلاعات حساب انجام نشد'
      )
      await userEvent
         .setup()
         .click(screen.getByRole('button', { name: 'تلاش دوباره' }))
      expect(await screen.findByDisplayValue('Ada')).toBeInTheDocument()
      expect(fetch).toHaveBeenCalledTimes(3)
   }
)

it('rejects malformed successful responses and recovers from a network failure', async () => {
   vi.stubGlobal(
      'fetch',
      vi
         .fn()
         .mockResolvedValueOnce(Response.json({ status: 'fail' }))
         .mockRejectedValueOnce(new Error('private error'))
         .mockResolvedValueOnce(Response.json(user))
         .mockResolvedValueOnce(Response.json(policy))
   )
   render(<EditProfilePage />)
   await screen.findByRole('alert')
   fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }))
   await screen.findByRole('alert')
   fireEvent.click(screen.getByRole('button', { name: 'تلاش دوباره' }))
   expect(await screen.findByDisplayValue('Ada')).toBeInTheDocument()
})

it.each(['resolve', 'reject'] as const)(
   'ignores a late %s after logout and aborts its read',
   async (outcome) => {
      const deferred = Promise.withResolvers<Response>()
      const fetch = vi.fn().mockReturnValue(deferred.promise)
      vi.stubGlobal('fetch', fetch)
      const { rerender } = render(<EditProfilePage />)
      const signal = fetch.mock.calls[0][1].signal as AbortSignal
      auth.authenticated = false
      rerender(<EditProfilePage />)
      expect(signal.aborted).toBe(true)
      await act(async () => {
         if (outcome === 'resolve') deferred.resolve(Response.json(user))
         else deferred.reject(new Error('aborted'))
         await deferred.promise.catch(() => {
            /* expected rejection in reject case */
         })
      })
      expect(screen.queryByDisplayValue('Ada')).not.toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'برای ادامه وارد حساب شوید' })
      ).toBeInTheDocument()
   }
)

it('allows a name-only save when read-only phone/email values are missing', async () => {
   const fetch = vi.fn().mockResolvedValue(Response.json({}))
   vi.stubGlobal('fetch', fetch)
   render(<UserForm initialData={{ name: 'Ada', email: null, phone: null }} />)
   await userEvent
      .setup()
      .click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))
   await waitFor(() => {
      expect(fetch).toHaveBeenCalledWith(
         '/api/profile',
         expect.objectContaining({
            method: 'PATCH',
            body: JSON.stringify({ name: 'Ada' }),
         })
      )
   })
})
