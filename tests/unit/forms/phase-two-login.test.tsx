import { UserAuthForm } from '@/app/login/components/user-auth-form'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const state = vi.hoisted<{
   policy: {
      loginEnabled: boolean
      emailLoginEnabled: boolean
      phoneLoginEnabled: boolean
      authBlockedMessage: string
   } | null
   policyFailed: boolean
}>(() => ({ policy: null, policyFailed: false }))
vi.mock('@/hooks/use-auth-policy', () => ({ useAuthPolicy: () => state }))
vi.mock('next/navigation', () => import('../support/navigation'))
const open = {
   loginEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   authBlockedMessage: 'توقف موقت',
}
beforeEach(() => {
   state.policy = { ...open }
   state.policyFailed = false
})
it('shows pending and failed policy states without offering an OTP', () => {
   state.policy = null
   const view = render(<UserAuthForm returnTo="/checkout" />)
   expect(screen.getByRole('status')).toBeInTheDocument()
   state.policyFailed = true
   view.rerender(<UserAuthForm returnTo="/checkout" />)
   expect(screen.getByRole('alert')).toHaveTextContent(
      'خواندن وضعیت ورود ناموفق بود'
   )
})
it.each([
   { ...open, loginEnabled: false },
   { ...open, emailLoginEnabled: false, phoneLoginEnabled: false },
])(
   'shows the configured blocked message when no login is allowed',
   (policy) => {
      state.policy = policy
      render(<UserAuthForm returnTo="/checkout" />)
      expect(screen.getByRole('alert')).toHaveTextContent('توقف موقت')
   }
)
it.each(['email', 'phone'] as const)(
   'selects the only enabled method: %s',
   (method) => {
      state.policy = {
         ...open,
         emailLoginEnabled: method === 'email',
         phoneLoginEnabled: method === 'phone',
      }
      render(<UserAuthForm returnTo="/checkout" />)
      expect(
         screen.getByRole('button', {
            name: method === 'email' ? 'ورود با ایمیل' : 'ورود با شماره موبایل',
         })
      ).toBeDisabled()
   }
)
it.each(['policy', 'code', 'message', 'json'])(
   'renders an API denial without trusting a malformed policy error: %s',
   async (kind) => {
      const response =
         kind === 'json'
            ? new Response('{', { status: 403 })
            : Response.json(
                 {
                    code: kind === 'code' ? 'OTHER' : 'AUTH_DISABLED',
                    message: kind === 'message' ? 42 : 'توقف موقت',
                 },
                 { status: 403 }
              )
      vi.stubGlobal(
         'fetch',
         vi.fn(() => Promise.resolve(response))
      )
      render(<UserAuthForm returnTo="/checkout" />)
      const user = userEvent.setup()
      await user.type(
         screen.getByPlaceholderText('name@example.com'),
         'buyer@example.test'
      )
      await user.click(screen.getByRole('button', { name: 'ورود با ایمیل' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
         kind === 'policy' ? 'توقف موقت' : 'ارسال کد انجام نشد.'
      )
   }
)
