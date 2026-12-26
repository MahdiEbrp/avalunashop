/**
 * Rich role cards in the invite form and edit-access panel: a role is never
 * a bare name — rank, plain-Persian description, key permission chips, and
 * a sensitive-lock badge when the actor cannot grant it.
 */
import { AccessPanel } from '@/app/admin/(dashboard)/users/[userId]/components/access-panel'
import { InviteAdminForm } from '@/app/admin/(dashboard)/users/owners/new/invite-form'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   return { ...actual, ...(await import('../support/navigation')) }
})
vi.mock('react-hot-toast', () => ({
   toast: { success: vi.fn(), error: vi.fn() },
}))

describe('role cards', () => {
   it('invite: seller sees descriptions, ranks, chips and locked sensitive roles', async () => {
      const user = userEvent.setup()
      render(<InviteAdminForm actorRoleIds={['seller']} />)

      /* Role cards live on the wizard's access step. */
      fireEvent.change(screen.getByLabelText('نام و نام خانوادگی *'), {
         target: { value: 'مریم' },
      })
      fireEvent.change(screen.getByLabelText('ایمیل'), {
         target: { value: 'maryam@example.com' },
      })
      await user.click(screen.getByRole('button', { name: 'ادامه: دسترسی' }))

      /* Description + rank + chips, not just the name. */
      expect(screen.getByText(/اختیار تام فروشگاه/)).toBeInTheDocument()
      expect(screen.getAllByText(/رتبه/).length).toBeGreaterThanOrEqual(7)
      expect(screen.getAllByText('محصولات').length).toBeGreaterThan(0)
      expect(screen.getAllByText(/بخش دیگر/).length).toBeGreaterThan(0)

      /* Sensitive roles carry the lock badge and cannot be picked. */
      expect(screen.getAllByText('نقش حساس').length).toBeGreaterThanOrEqual(3)
      const owner = screen.getByRole('button', { name: /ادمین سایت \(مالک\)/ })
      expect(owner).toBeDisabled()
      expect(
         screen.getAllByText(/فقط ادمین سایت می‌تواند بدهد/).length
      ).toBeGreaterThan(0)

      /* Non-sensitive staff roles stay pickable. */
      expect(
         screen.getByRole('button', { name: /محصول‌گذار/ })
      ).not.toBeDisabled()
      expect(
         screen.getByRole('button', { name: /انباردار/ })
      ).not.toBeDisabled()
   })

   it('edit access: same cards with checkboxes', () => {
      render(
         <AccessPanel
            userId="u1"
            initialRoleIds={['catalog']}
            actorRoleIds={['seller']}
            isSelf={false}
         />
      )

      expect(screen.getByText(/بدون سفارش و مشتری/)).toBeInTheDocument()
      expect(screen.getAllByText(/رتبه/).length).toBeGreaterThanOrEqual(7)
      expect(screen.getAllByText('نقش حساس').length).toBeGreaterThanOrEqual(3)
      expect(screen.getByLabelText(/محصول‌گذار/)).toBeChecked()
   })
})
