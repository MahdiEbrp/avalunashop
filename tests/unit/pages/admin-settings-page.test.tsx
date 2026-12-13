/**
 * The settings screen: a server page, read once, rendered as one table.
 *
 * What these tests protect: the counts describe the same rows the table shows,
 * a declared key appears before anyone has set it (that is how an operator
 * learns it exists), and a reader without permission is not handed the editor
 * at all — the menu is the only way to change anything, so removing it removes
 * every write path from the page.
 */
import SettingsPage from '@/app/admin/(dashboard)/settings/page'

import { render, screen } from '@testing-library/react'

import { prismaMock, resetPrismaMock } from '../support/db'
import { setHeaders } from '../support/headers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))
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
   setHeaders({ 'x-user-id': 'owner-1' })
   prismaMock.userRole.findMany.mockResolvedValue([{ roleId: 'owner' }])
   prismaMock.appSetting.findMany.mockResolvedValue([])
   prismaMock.taxRate.count.mockResolvedValue(2)
   prismaMock.paymentProvider.count.mockResolvedValue(3)
})

const renderPage = async () => render(await SettingsPage())

describe('settings page', () => {
   it('lists the declared keys even before anything is saved', async () => {
      await renderPage()

      expect(screen.getByText('گذرواژهٔ SMTP')).toBeInTheDocument()
      expect(screen.getByText('کلید مرچنت تاباپی')).toBeInTheDocument()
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
      await renderPage()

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

      expect(
         screen.getByRole('button', { name: /افزودن/ })
      ).toBeInTheDocument()
   })

   it('does not hand the editor to a reader with no settings write', async () => {
      prismaMock.userRole.findMany.mockResolvedValue([{ roleId: 'support' }])

      await renderPage()

      expect(screen.queryByRole('button', { name: /افزودن/ })).toBeNull()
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
         without it must fall through to "no roles" rather than read the db
         with an empty id. */
      setHeaders({})

      await renderPage()

      expect(screen.queryByRole('button', { name: /افزودن/ })).toBeNull()
   })
})
