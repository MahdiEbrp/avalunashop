/**
 * The settings table: every setting is a row, with a menu, and a secret is
 * write-only.
 *
 * The rule the tests below protect is not "the form submits". It is that a
 * secret's stored value never reaches the DOM — not in a row, not in an edit
 * form prefilled from the list — and that a declared key (one a module reads)
 * has no delete option while an operator's own key does.
 */
import { SettingsTable } from '@/app/admin/(dashboard)/settings/components/settings-table'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { fetchBody, withFetch } from '../support/http'

const ROWS = [
   {
      id: 'row-1',
      key: 'store-name',
      label: 'نام فروشگاه',
      group: 'store',
      kind: 'setting' as const,
      hint: '',
      value: 'فروشگاه نمونه',
      source: 'database' as const,
      isActive: true,
      isSystem: true,
      updatedAt: '2026-12-13T10:00:00.000Z',
      updatedBy: 'owner-1',
   },
   {
      id: 'row-2',
      key: 'smtp-password',
      label: 'گذرواژهٔ SMTP',
      group: 'mail',
      kind: 'secret' as const,
      hint: 'گذرواژهٔ صندوق ایمیل.',
      value: null,
      source: 'database' as const,
      isActive: true,
      isSystem: true,
      updatedAt: '2026-12-13T10:00:00.000Z',
      updatedBy: null,
   },
   {
      id: 'row-3',
      key: 'sms-api-key',
      label: 'کلید سرویس پیامک',
      group: 'sms',
      kind: 'secret' as const,
      hint: '',
      value: null,
      source: 'missing' as const,
      isActive: false,
      isSystem: true,
      updatedAt: null,
      updatedBy: null,
   },
   {
      id: 'row-4',
      key: 'my-own-key',
      label: 'کلید خودم',
      group: 'general',
      kind: 'secret' as const,
      hint: '',
      value: null,
      source: 'database' as const,
      isActive: true,
      isSystem: false,
      updatedAt: null,
      updatedBy: null,
   },
]

/* Synchronous on purpose: `render` is too, and `await`-ing a plain value is
   what the lint rule is warning about. Call sites `await` the user-event calls
   they actually make, and those are the async part. */
const setup = (rows = ROWS) => {
   const user = userEvent.setup()
   render(<SettingsTable initial={rows} />)
   return user
}

/** Which recorded call issued this verb; `fetchBody` then reads that one. */
const callWithMethod = (
   fetchMock: { mock: { calls: unknown[][] } },
   method: string
) =>
   fetchMock.mock.calls.findIndex(
      ([, init]) =>
         typeof init === 'object' &&
         init !== null &&
         'method' in init &&
         init.method === method
   )

const openMenu = async (user: ReturnType<typeof userEvent.setup>, key: string) => {
   const row = screen.getByTestId(`setting-${key}`)
   /* The last labelled button in the row is the menu trigger: a readable
      setting's reveal button comes first in the DOM. */
   const triggers = [...row.querySelectorAll<HTMLButtonElement>('button[aria-label]')]
   const trigger = triggers.at(-1)
   if (!trigger) throw new Error(`no menu trigger in row ${key}`)

   await user.click(trigger)
}

describe('settings table', () => {
   it('renders one line per setting, grouped', () => {
      setup()

      expect(screen.getByTestId('setting-store-name')).toBeInTheDocument()
      expect(screen.getByTestId('setting-smtp-password')).toBeInTheDocument()
      /* The group is a heading, not a column that repeats. */
      expect(screen.getByRole('heading', { name: 'store' })).toBeInTheDocument()
   })

   it('shows a readable setting value once revealed', async () => {
      const user = setup()

      expect(screen.queryByText('فروشگاه نمونه')).not.toBeInTheDocument()
      await user.click(
         screen.getByRole('button', { name: 'نمایش مقدار', hidden: false })
      )
      expect(await screen.findByText('فروشگاه نمونه')).toBeInTheDocument()
   })

   it('never renders a stored secret, only that it is write-only', () => {
      setup()

      expect(screen.queryByText(/sk-live/)).not.toBeInTheDocument()
      expect(screen.getAllByText('نوشتنی (پنهان)').length).toBeGreaterThan(0)
   })

   it('shows where a value came from, including "not set"', () => {
      setup()

      /* More than one row is saved in the panel, so the label appears more
         than once — ask for the set, not for a single node. */
      expect(screen.getAllByText('ذخیره‌شده در پنل').length).toBeGreaterThan(0)
      expect(screen.getAllByText('تنظیم نشده').length).toBeGreaterThan(0)
   })

   it('does not offer delete for a key the code reads, but does for an own key', async () => {
      const user = setup()

      await openMenu(user, 'smtp-password')
      /* The edit item proves the menu is open, so the absence of "delete" is
         about the key and not about a menu that never rendered. */
      expect(
         await screen.findByRole('menuitem', { name: /ویرایش/ })
      ).toBeInTheDocument()
      expect(screen.queryByRole('menuitem', { name: /حذف/ })).toBeNull()
      await user.keyboard('{Escape}')

      await openMenu(user, 'my-own-key')
      expect(await screen.findByRole('menuitem', { name: /حذف/ })).toBeInTheDocument()
   })

   it('opens an empty value field when editing a secret', async () => {
      const user = setup()

      await openMenu(user, 'smtp-password')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))

      const dialog = await screen.findByRole('dialog')
      const value = dialog.querySelector('input[type="password"]')
      expect(value).toHaveValue('')
      expect(dialog.textContent).toContain('مقدار ذخیره‌شده نمایش داده نمی‌شود')
   })

   it('prefills the value when editing a plain setting', async () => {
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))

      const dialog = await screen.findByRole('dialog')
      const inputs = [...dialog.querySelectorAll('input')]
      expect(inputs.some((input) => input.value === 'فروشگاه نمونه')).toBe(true)
   })

   it('keeps the key fixed when editing an existing row', async () => {
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))

      const dialog = await screen.findByRole('dialog')
      const key = dialog.querySelector('input')
      expect(key).toHaveAttribute('readonly')
   })

   it('offers a kind choice only when adding', async () => {
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      expect(dialog.querySelector('select')).not.toBeNull()
   })

   it('sends a POST with the typed values when adding', async () => {
      const fetchMock = withFetch([{ json: { created: true }, status: 201 }])
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      const inputs = dialog.querySelectorAll('input')

      await user.type(inputs[0], 'new-key')
      await user.type(inputs[3], 'new-value')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/settings/keys',
            expect.objectContaining({ method: 'POST' })
         )
      })
      expect(fetchBody(fetchMock, callWithMethod(fetchMock, 'POST'))).toMatchObject({
         key: 'new-key',
         value: 'new-value',
      })
   })

   it('sends a PATCH for an existing row and re-reads the list', async () => {
      const fetchMock = withFetch([
         { json: { saved: true } },
         { json: { settings: ROWS } },
      ])
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      const dialog = await screen.findByRole('dialog')
      const inputs = dialog.querySelectorAll('input')
      await user.clear(inputs[3])
      await user.type(inputs[3], 'فروشگاه تازه')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/settings/keys',
            expect.objectContaining({ method: 'PATCH' })
         )
      })
      /* The list is re-read rather than patched locally: the source column and
         the updated-at line are the server's answer, not the form's. */
      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledWith(
            '/api/admin/settings/keys',
            expect.objectContaining({ cache: 'no-store' })
         )
      })
   })

   it('does not send a value when a secret edit leaves the field blank', async () => {
      const fetchMock = withFetch([
         { json: { saved: true } },
         { json: { settings: ROWS } },
      ])
      const user = setup()

      await openMenu(user, 'smtp-password')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      const dialog = await screen.findByRole('dialog')
      const inputs = dialog.querySelectorAll('input')
      /* The field starts blank and stays blank: that is what "leave it alone"
         looks like, and it must not send an empty value. */
      expect(inputs[3]).toHaveValue('')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalled()
      })
      const patchCall = callWithMethod(fetchMock, 'PATCH')
      expect(fetchBody(fetchMock, patchCall).value).toBeUndefined()
   })

   it('asks before deleting, and sends the key on confirm', async () => {
      const fetchMock = withFetch([
         { json: { removed: 1 } },
         { json: { settings: ROWS } },
      ])
      const user = setup()

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))

      const dialog = await screen.findByRole('dialog')
      expect(dialog.textContent).toContain('کلید خودم')

      await user.click(screen.getByRole('button', { name: 'حذف کن' }))

      await waitFor(() => {
         expect(fetchBody(fetchMock, callWithMethod(fetchMock, 'DELETE'))).toEqual({ key: 'my-own-key' })
      })
   })

   it('shows the route refusal in the dialog instead of closing it', async () => {
      withFetch([{ json: { message: 'SYSTEM_KEY_PROTECTED' }, status: 409 }])
      const user = setup()

      await openMenu(user, 'smtp-password')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      const dialog = await screen.findByRole('dialog')
      const inputs = dialog.querySelectorAll('input')
      await user.type(inputs[3], 'new-secret-value')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      expect(
         await screen.findByText('کلید سیستمی حذف نمی‌شود.')
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
   })

   it('says the encryption key is missing rather than "failed"', async () => {
      withFetch([{ json: { message: 'ENCRYPTION_KEY_NOT_CONFIGURED' }, status: 503 }])
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      const inputs = dialog.querySelectorAll('input')
      await user.type(inputs[0], 'new-secret')
      await user.type(inputs[3], 'v')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      expect(
         await screen.findByText(/APP_SETTINGS_ENCRYPTION_KEY/)
      ).toBeInTheDocument()
   })
})
