import { InquiryStatusForm } from '@/app/admin/(dashboard)/contact-inquiries/status-form'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

const labels = {
   open: 'باز',
   inProgress: 'در حال بررسی',
   closed: 'بسته',
   save: 'ذخیره وضعیت',
   updated: 'ثبت شد',
   failed: 'خطا در ثبت',
}

afterEach(() => {
   vi.unstubAllGlobals()
})

describe('contact inquiry status editor', () => {
   it('sends an encoded id and chosen status, then announces success', async () => {
      const send = vi.fn().mockResolvedValue({ ok: true })
      vi.stubGlobal('fetch', send)
      render(
         <InquiryStatusForm id="a/b" initialStatus="OPEN" labels={labels} />
      )
      const user = userEvent.setup()
      await user.click(screen.getByRole('combobox'))
      await user.click(
         await screen.findByRole('option', { name: labels.closed })
      )
      fireEvent.click(screen.getByRole('button', { name: labels.save }))
      await waitFor(() =>
         expect(screen.getByRole('status')).toHaveTextContent(labels.updated)
      )
      expect(send).toHaveBeenCalledWith(
         '/api/admin/contact-inquiries/a%2Fb',
         expect.objectContaining({
            method: 'PATCH',
            body: '{"status":"CLOSED"}',
         })
      )
   })

   it('does not claim success when the response fails or the network rejects', async () => {
      const send = vi
         .fn()
         .mockResolvedValueOnce({ ok: false })
         .mockRejectedValueOnce(new Error('offline'))
      vi.stubGlobal('fetch', send)
      render(
         <InquiryStatusForm
            id="inquiry-1"
            initialStatus="IN_PROGRESS"
            labels={labels}
         />
      )
      fireEvent.click(screen.getByRole('button', { name: labels.save }))
      await waitFor(() =>
         expect(screen.getByRole('status')).toHaveTextContent(labels.failed)
      )
      fireEvent.click(screen.getByRole('button', { name: labels.save }))
      await waitFor(() => {
         expect(send).toHaveBeenCalledTimes(2)
      })
      expect(screen.getByRole('status')).toHaveTextContent(labels.failed)
   })
})
