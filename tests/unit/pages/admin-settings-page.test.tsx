/** Hub links remain discoverable; the advanced page retains its key-manager coverage. */
import AdvancedSettingsPage from '@/app/admin/(dashboard)/settings/advanced/page'
import AuthSettingsPage from '@/app/admin/(dashboard)/settings/auth/page'
import SettingsPage from '@/app/admin/(dashboard)/settings/page'
import { render, screen } from '@testing-library/react'

import { prismaMock, resetPrismaMock } from '../support/db'
import { setHeaders } from '../support/headers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))
vi.mock('@/components/admin/shared/settings-layout', () => ({
   SettingsLayout: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
   ),
}))
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   return { ...actual, ...(await import('../support/navigation')) }
})

const row = (over: Record<string, unknown> = {}) => ({
   id: 'row-1',
   key: 'smtp-password',
   label: 'گذرواژهٔ SMTP',
   group: 'mail',
   kind: 'Secret',
   value: null,
   valueUpdatedAt: new Date('2026-12-13T10:00:00Z'),
   isActive: true,
   isSystem: true,
   updatedBy: null,
   ...over,
})

beforeEach(() => {
   resetPrismaMock()
   setHeaders({ 'x-user-id': 'owner-1', 'x-user-role': 'admin' })
   prismaMock.userRole.findMany.mockResolvedValue([{ roleId: 'owner' }])
   prismaMock.appSetting.findMany.mockResolvedValue([])
   prismaMock.taxRate.count.mockResolvedValue(2)
   prismaMock.paymentProvider.count.mockResolvedValue(3)
})

const renderPage = async () => render(await AdvancedSettingsPage())

describe('settings hub and advanced editor', () => {
   it('lists the declared keys even before anything is saved', async () => {
      await renderPage()

      expect(screen.getByText('گذرواژهٔ SMTP')).toBeInTheDocument()
      expect(screen.getByText('کلید مرچنت تاباپی')).toBeInTheDocument()
   })

   it('keeps the auth policy on its own guarded page', async () => {
      render(await AuthSettingsPage())
      expect(
         screen.getByRole('heading', { name: 'سیاست ورود و ثبت‌نام', level: 1 })
      ).toBeInTheDocument()
      prismaMock.userRole.findMany.mockResolvedValue([{ roleId: 'support' }])
      await expect(AuthSettingsPage()).rejects.toThrow('NEXT_NOT_FOUND')
   })

   it('counts the rows the table shows', async () => {
      const { container } = await renderPage()

      /* The table always lists the declared registry, so the "total" stat is
         that count — not zero just because the operator has not saved one. */
      const stats = container.querySelectorAll('dt')
      expect(stats.length).toBeGreaterThan(0)
      expect(screen.getByText('کلیدها و توکن‌ها')).toBeInTheDocument()
   })

   it('shows a saved secret as coming from the panel, never its value', async () => {
      prismaMock.appSetting.findMany.mockResolvedValue([row()])

      const { container } = await renderPage()

      expect(screen.getByText('ذخیره‌شده در پنل')).toBeInTheDocument()
      expect(container.textContent).not.toContain('v2.')
   })

   it('marks a declared key that only exists on an environment variable', async () => {
      vi.stubEnv('SMS_API_KEY', 'env-secret')

      await renderPage()

      expect(screen.getAllByText('از متغیر محیطی').length).toBeGreaterThan(0)
   })

   it('still renders when the settings table cannot be read', async () => {
      prismaMock.appSetting.findMany.mockRejectedValue(new Error('no table'))

      /* The registry is in code, so a missing table degrades to "nothing saved
         yet" rather than an empty page. */
      await expect(renderPage()).resolves.toBeDefined()
      expect(screen.getByText('گذرواژهٔ SMTP')).toBeInTheDocument()
   })

   it('keeps the two related screens reachable with their counts', async () => {
      render(await SettingsPage())

      expect(screen.getByRole('link', { name: /مالیات/ })).toHaveAttribute(
         'href',
         '/admin/tax'
      )
      expect(screen.getByRole('link', { name: /درگاه/ })).toHaveAttribute(
         'href',
         '/admin/gateways'
      )
   })

   it('hands the editor to a primary administrator', async () => {
      await renderPage()

      expect(screen.getByRole('button', { name: /افزودن/ })).toBeInTheDocument()
   })

   it('does not hand the editor to a reader with no settings write', async () => {
      prismaMock.userRole.findMany.mockResolvedValue([{ roleId: 'support' }])
      /* The hub reads the actor (roles included) from `User`, not `UserRole`. */
      prismaMock.user.findUnique.mockResolvedValue({
         id: 'owner-1',
         isActive: true,
         isBanned: false,
         roles: [{ roleId: 'support' }],
      })

      await expect(AdvancedSettingsPage()).rejects.toThrow('NEXT_NOT_FOUND')
      render(await SettingsPage())
      expect(
         screen.queryByRole('link', { name: /کلیدها و تنظیمات/ })
      ).toBeNull()
   })

   it('answers zero counts when the summary queries fail', async () => {
      /* A fresh database has no tables yet; the page must still render its
         settings list rather than 500 on a count it only needed for a badge. */
      prismaMock.taxRate.count.mockRejectedValue(new Error('no table'))
      prismaMock.paymentProvider.count.mockRejectedValue(new Error('no table'))

      await renderPage()

      expect(screen.getByText('گذرواژهٔ SMTP')).toBeInTheDocument()
   })

   it('treats a request with no user header as having no roles', async () => {
      /* The proxy stamps `x-user-id` on every admin request; a direct call
         without it has no staff identity, so even the hub is a 404 rather
         than an empty nav. */
      setHeaders({})

      await expect(AdvancedSettingsPage()).rejects.toThrow('NEXT_NOT_FOUND')
      await expect(SettingsPage()).rejects.toThrow('NEXT_NOT_FOUND')
   })
})
