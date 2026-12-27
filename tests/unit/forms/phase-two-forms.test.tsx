import { AuthPolicyForm } from '@/app/admin/(dashboard)/settings/components/auth-policy-form'
import { CarrierMappings } from '@/app/admin/(dashboard)/shipping/components/carrier-mappings'
import { LocationPicker } from '@/components/ui/location-picker'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { noop } from '../support/noop'

const policy = {
   loginEnabled: true,
   signupEnabled: true,
   emailLoginEnabled: true,
   phoneLoginEnabled: true,
   usernameLoginEnabled: true,
   authBlockedMessage: 'بسته',
}
const user = () => userEvent.setup({ pointerEventsCheck: 0 })
/* Radix Select: open the combobox, then pick the option by its label. */
const pickOption = async (label: string, option: string) => {
   const actor = user()
   await actor.click(screen.getByRole('combobox', { name: label }))
   await actor.click(await screen.findByRole('option', { name: option }))
}

it('cascades province and city and resets city when province changes', async () => {
   const change = vi.fn()
   const view = render(<LocationPicker value="" onChange={change} />)
   expect(screen.getByLabelText('شهر')).toBeDisabled()
   await pickOption('استان', 'تهران')
   expect(change).toHaveBeenLastCalledWith('', '', 'amar-p-23')
   await pickOption('شهر', 'تهران')
   expect(change).toHaveBeenLastCalledWith(
      'تهران',
      'amar-c-2301021576',
      'amar-p-23'
   )
   view.rerender(<LocationPicker value="تهران" onChange={change} disabled />)
   expect(screen.getByLabelText('استان')).toBeDisabled()
})
it('edits auth switches and saves a policy without changing currency', async () => {
   const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(policy))
      .mockResolvedValueOnce(Response.json({ saved: true }))
   vi.stubGlobal('fetch', fetchMock)
   render(<AuthPolicyForm />)
   await waitFor(() =>
      expect(screen.getByLabelText('پیام غیرفعال بودن')).toBeEnabled()
   )
   expect(
      screen.getByText('ورود مشتری با نام کاربری و رمز عبور')
   ).toBeInTheDocument()
   await user().click(screen.getByLabelText('ورود مشتری'))
   await user().clear(screen.getByLabelText('پیام غیرفعال بودن'))
   await user().type(screen.getByLabelText('پیام غیرفعال بودن'), 'توقف موقت')
   await user().click(
      screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
   )
   await user().click(screen.getByRole('button', { name: 'ذخیره سیاست ورود' }))
   expect(await screen.findByText('تنظیمات ذخیره شد')).toBeInTheDocument()
   expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/admin/settings',
      expect.objectContaining({
         method: 'PUT',
         body: JSON.stringify({
            ...policy,
            loginEnabled: false,
            authBlockedMessage: 'توقف موقت',
         }),
      })
   )
})
it.each(['http', 'network'])(
   'handles failed settings read: %s',
   async (kind) => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            kind === 'http'
               ? Promise.resolve(new Response('', { status: 500 }))
               : Promise.reject(new Error('offline'))
         )
      )
      render(<AuthPolicyForm />)
      expect(
         await screen.findByText('خواندن تنظیمات ناموفق بود')
      ).toBeInTheDocument()
      /* Nothing loaded, so the wizard cannot advance to a save. */
      expect(
         screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
      ).toBeDisabled()
   }
)
it.each(['http', 'network'])(
   'handles failed settings write: %s',
   async (kind) => {
      const fetchMock = vi.fn().mockResolvedValueOnce(Response.json(policy))
      if (kind === 'http')
         fetchMock.mockResolvedValueOnce(new Response('', { status: 400 }))
      else fetchMock.mockRejectedValueOnce(new Error('offline'))
      vi.stubGlobal('fetch', fetchMock)
      render(<AuthPolicyForm />)
      await waitFor(() =>
         expect(screen.getByLabelText('پیام غیرفعال بودن')).toBeEnabled()
      )
      await user().click(screen.getByLabelText('ورود مشتری'))
      await user().click(
         screen.getByRole('button', { name: 'ادامه: بازبینی و ذخیره' })
      )
      await user().click(
         screen.getByRole('button', { name: 'ذخیره سیاست ورود' })
      )
      expect(
         await screen.findByText(
            kind === 'http' ? 'ذخیره ناموفق بود' : 'ارتباط ناموفق بود'
         )
      ).toBeInTheDocument()
   }
)
it('requires a successful dry run before applying imported mappings', async () => {
   const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ count: 1 }))
      .mockResolvedValueOnce(Response.json({ count: 1 }))
   vi.stubGlobal('fetch', fetchMock)
   render(<CarrierMappings />)
   const apply = screen.getByRole('button', {
      name: 'ثبت نگاشت اعتبارسنجی‌شده',
   })
   expect(apply).toBeDisabled()
   fireEvent.change(screen.getByLabelText('محتوای نگاشت'), {
      target: { value: JSON.stringify({ carrierCode: 'Post' }) },
   })
   await user().click(
      screen.getByRole('button', { name: 'اعتبارسنجی بدون ذخیره' })
   )
   await waitFor(() => expect(apply).toBeEnabled())
   await user().click(apply)
   expect(await screen.findByText('1 نگاشت: ذخیره شد')).toBeInTheDocument()
   expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/admin/shipping-city-mappings?apply=true',
      expect.objectContaining({ method: 'POST' })
   )
   expect(apply).toBeDisabled()
   await user().click(screen.getByRole('combobox', { name: 'شرکت حمل' }))
   await user().click(await screen.findByRole('option', { name: 'Tipax' }))
   expect(screen.getByLabelText('محتوای نگاشت')).toHaveValue('')
})
it.each(['malformed', 'carrier', 'http', 'network'])(
   'reports mapping validation failure: %s',
   async (kind) => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            kind === 'network'
               ? Promise.reject(new Error('offline'))
               : Promise.resolve(
                    Response.json(
                       { message: 'INVALID_MAPPING' },
                       { status: 400 }
                    )
                 )
         )
      )
      render(<CarrierMappings />)
      fireEvent.change(screen.getByLabelText('محتوای نگاشت'), {
         target: {
            value:
               kind === 'malformed'
                  ? '{'
                  : JSON.stringify({
                       carrierCode: kind === 'carrier' ? 'Tipax' : 'Post',
                    }),
         },
      })
      await user().click(
         screen.getByRole('button', { name: 'اعتبارسنجی بدون ذخیره' })
      )
      await waitFor(() =>
         expect(screen.getByRole('status')).not.toBeEmptyDOMElement()
      )
      expect(
         screen.getByRole('button', { name: 'ثبت نگاشت اعتبارسنجی‌شده' })
      ).toBeDisabled()
   }
)
it('exports carrier mappings as downloadable JSON and reports failed exports', async () => {
   const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
         Response.json({ version: 1, carrierCode: 'Post', mappings: [] })
      )
      .mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockRejectedValueOnce(new Error('offline'))
   vi.stubGlobal('fetch', fetchMock)
   const create = vi.fn(() => 'blob:test')
   const revoke = vi.fn()
   vi.stubGlobal(
      'URL',
      class extends URL {
         static readonly createObjectURL = create
         static readonly revokeObjectURL = revoke
      }
   )
   vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(noop)
   render(<CarrierMappings />)
   const button = screen.getByRole('button', { name: 'خروجی JSON' })
   await user().click(button)
   await waitFor(() => {
      expect(create).toHaveBeenCalled()
   })
   expect(revoke).toHaveBeenCalledWith('blob:test')
   expect(screen.getByLabelText('محتوای نگاشت')).toHaveValue(
      JSON.stringify({ version: 1, carrierCode: 'Post', mappings: [] }, null, 2)
   )
   await user().click(button)
   expect(await screen.findByText('دریافت فایل ناموفق بود')).toBeInTheDocument()
   await user().click(button)
   await waitFor(() => expect(button).toBeEnabled())
})
it('reads import files, handles empty selection and rejects oversized files', async () => {
   render(<CarrierMappings />)
   const input = screen.getByLabelText('ورود فایل JSON')
   fireEvent.change(input, { target: { files: [] } })
   fireEvent.change(input, { target: { files: [{ size: 1_000_001 }] } })
   expect(
      await screen.findByText('فایل بیش از حد بزرگ است')
   ).toBeInTheDocument()
   fireEvent.change(input, {
      target: {
         files: [{ size: 100, text: () => Promise.resolve('{"version":1}') }],
      },
   })
   await waitFor(() =>
      expect(screen.getByLabelText('محتوای نگاشت')).toHaveValue('{"version":1}')
   )
})
it('handles non-Error mapping failures and resetting a selected city', async () => {
   vi.stubGlobal('fetch', vi.fn().mockRejectedValue('offline'))
   const change = vi.fn()
   render(
      <>
         <CarrierMappings />
         <LocationPicker value="تهران" onChange={change} />
      </>
   )
   fireEvent.change(screen.getByLabelText('محتوای نگاشت'), {
      target: { value: '{"carrierCode":"Post"}' },
   })
   await user().click(
      screen.getByRole('button', { name: 'اعتبارسنجی بدون ذخیره' })
   )
   expect(await screen.findByText('خطای ارتباط')).toBeInTheDocument()
   await pickOption('شهر', 'انتخاب شهر')
   expect(change).toHaveBeenCalledWith('', '', 'amar-p-23')
})
it('aborts the settings read when leaving the page', async () => {
   let rejectRequest: (error: Error) => void = (error: Error) => {
      throw error
   }
   vi.stubGlobal(
      'fetch',
      vi.fn(
         () =>
            new Promise((_resolve, reject) => {
               rejectRequest = reject
            })
      )
   )
   const { unmount } = render(<AuthPolicyForm />)
   unmount()
   rejectRequest(new Error('aborted'))
   await Promise.resolve()
})
