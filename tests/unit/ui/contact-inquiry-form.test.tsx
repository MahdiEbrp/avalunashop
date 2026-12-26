import { ContactInquiryForm } from '@/components/content/contact-inquiry-form'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('public contact inquiry form', () => {
   afterEach(() => vi.unstubAllGlobals())

   it('submits without requiring shop-specific contact details and confirms success', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true })
      vi.stubGlobal('fetch', fetchMock)
      render(<ContactInquiryForm />)
      fireEvent.change(screen.getByLabelText('نام'), {
         target: { value: 'کاربر' },
      })
      fireEvent.change(screen.getByLabelText('ایمیل (اختیاری)'), {
         target: { value: 'user@example.com' },
      })
      fireEvent.change(screen.getByLabelText('موضوع'), {
         target: { value: 'پیگیری سفارش' },
      })
      fireEvent.change(screen.getByLabelText('پیام'), {
         target: { value: 'برای پیگیری سفارش پیام می‌دهم.' },
      })
      const form = screen.getByRole('button', {
         name: 'ارسال پیام',
      }).parentElement
      if (!form) throw new Error('Expected form wrapper')
      fireEvent.submit(form)
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/contact',
            expect.objectContaining({ method: 'POST' })
         )
      })
      expect(await screen.findByRole('status')).toHaveTextContent(
         'پیام شما ثبت شد'
      )
   })

   it('keeps the honeypot clipped in place instead of shifting the page', () => {
      const { container } = render(<ContactInquiryForm />)
      const honeypot = container.querySelector('input[name="website"]')
      const label = honeypot?.closest('label')
      /* A huge negative offset (-left-2500) widened the RTL document and
         mobile browsers opened /contact on the blank area left of the
         content; sr-only clips the field without moving it. */
      expect(label?.className).toContain('sr-only')
      expect(label?.className).not.toMatch(/-left-|-right-/)
      expect(container.querySelector('.opacity-0')).toBeNull()
   })

   it('shows a recoverable error when the request fails', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')))
      render(<ContactInquiryForm />)
      const form = screen.getByRole('button', {
         name: 'ارسال پیام',
      }).parentElement
      if (!form) throw new Error('Expected form wrapper')
      fireEvent.submit(form)
      expect(await screen.findByRole('alert')).toHaveTextContent(
         'ارسال پیام انجام نشد'
      )
   })
})
