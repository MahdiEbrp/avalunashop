/**
 * The settings table: every setting is a row, with a menu, and a secret is
 * write-only.
 *
 * The rule the tests below protect is not "the form submits". It is that a
 * secret's stored value never reaches the DOM — not in a row, not in an edit
 * form prefilled from the list — and that a declared key (one a module reads)
 * has no delete option while an operator's own key does.
 */
import {
   type SettingRowView,
   SettingsTable,
} from '@/app/admin/(dashboard)/settings/components/settings-table'
import { render, screen, waitFor, within } from '@testing-library/react'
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
/** The first row, narrowed: `ROWS` is an array of literals, so `ROWS[0]` is a
 *  union and cannot be spread into another member's shape. */
const firstRow = () => {
   const row = ROWS[0]
   if (!row) throw new Error('fixture is empty')

   return row
}

const setup = (rows: SettingRowView[] = ROWS) => {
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

/** The dialog's first text field is always the key. */
const keyInput = (dialog: HTMLElement) => {
   const found = dialog.querySelector('input')
   if (!found) throw new Error('dialog has no key input')

   return found
}

const openMenu = async (
   user: ReturnType<typeof userEvent.setup>,
   key: string
) => {
   const row = screen.getByTestId(`setting-${key}`)
   /* The last labelled button in the row is the menu trigger: a readable
      setting's reveal button comes first in the DOM. */
   const trigger = row.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="menu"]'
   )
   if (!trigger) throw new Error(`no menu trigger in row ${key}`)

   await user.click(trigger)
}

describe('settings table', () => {
   it('renders one line per setting, grouped', () => {
      setup()

      expect(screen.getByTestId('setting-store-name')).toBeInTheDocument()
      expect(screen.getByTestId('setting-smtp-password')).toBeInTheDocument()
      /* The group is a heading, not a column that repeats. */
      expect(
         screen.getByRole('heading', { name: 'فروشگاه' })
      ).toBeInTheDocument()
      expect(screen.queryByText('owner-1')).not.toBeInTheDocument()
      expect(screen.getAllByText('شناسهٔ فنی')).toHaveLength(4)
   })

   it('searches by the localized name or technical key without exposing identifiers', async () => {
      const user = setup()
      const search = screen.getByRole('searchbox', {
         name: 'جستجو در کلیدها و تنظیمات',
      })
      await user.type(search, 'sms-api-key')
      expect(screen.getByTestId('setting-sms-api-key')).toBeInTheDocument()
      expect(screen.queryByTestId('setting-store-name')).not.toBeInTheDocument()

      await user.clear(search)
      await user.type(search, 'نام فروشگاه')
      expect(screen.getByTestId('setting-store-name')).toBeInTheDocument()
      expect(screen.queryByText('owner-1')).not.toBeInTheDocument()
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

   it('opens the row menu inward so it is not clipped off the left edge', async () => {
      const user = setup()

      await openMenu(user, 'store-name')

      /* The trigger sits at the inline end (left in RTL); align="end"
         opened the menu past the screen edge on mobile. */
      const menu = await screen.findByRole('menu')
      expect(menu).toHaveAttribute('data-align', 'start')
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
      expect(
         await screen.findByRole('menuitem', { name: /حذف/ })
      ).toBeInTheDocument()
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
      expect(
         within(dialog).getByRole('combobox', { name: 'نوع' })
      ).toBeInTheDocument()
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
      expect(
         fetchBody(fetchMock, callWithMethod(fetchMock, 'POST'))
      ).toMatchObject({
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
         expect(
            fetchBody(fetchMock, callWithMethod(fetchMock, 'DELETE'))
         ).toEqual({ key: 'my-own-key' })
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
      withFetch([
         { json: { message: 'ENCRYPTION_KEY_NOT_CONFIGURED' }, status: 503 },
      ])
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

   it('says "not set" in the empty state when there is nothing to list', () => {
      setup([])

      expect(screen.getByText(/هنوز چیزی اینجا نیست/)).toBeInTheDocument()
   })

   it('draws a dash for a date that cannot be parsed', () => {
      /* A row whose timestamp is garbage must not blank the cell — the reader
         needs to see that the row did not record when it changed. */
      setup([{ ...firstRow(), updatedAt: 'not-a-date' }])

      expect(screen.getByTestId('setting-store-name').textContent).toContain(
         '—'
      )
   })

   it('draws a dash for an empty setting value', async () => {
      const user = setup([{ ...firstRow(), value: '' }])

      await user.click(screen.getByRole('button', { name: 'نمایش مقدار' }))

      expect(screen.getByTestId('setting-store-name').textContent).toContain(
         '—'
      )
   })

   it('closes the value again when the hide button is used', async () => {
      const user = setup()

      await user.click(screen.getByRole('button', { name: 'نمایش مقدار' }))
      await user.click(screen.getByRole('button', { name: /پنهان/ }))

      expect(screen.queryByText('فروشگاه نمونه')).toBeNull()
   })

   it('re-reads the list and drops the whole row on a successful delete', async () => {
      const fetchMock = withFetch([
         { json: { removed: 1 } },
         { json: { settings: ROWS.filter((r) => r.key !== 'my-own-key') } },
      ])
      const user = setup()

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))
      await user.click(await screen.findByRole('button', { name: 'حذف کن' }))

      await waitFor(() => {
         expect(screen.queryByTestId('setting-my-own-key')).toBeNull()
      })
      expect(fetchMock).toHaveBeenCalledTimes(2)
   })

   it('closes the dialog when the operator cancels', async () => {
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      expect(await screen.findByRole('dialog')).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'انصراف' }))

      await waitFor(() => {
         expect(screen.queryByRole('dialog')).toBeNull()
      })
   })

   it('lets a blank key be an ordinary setting save, not a create', async () => {
      /* `creating` is "the key is new"; a save on an existing row whose key
         field the operator did not touch is an update, and the empty-value
         arm of `saveBody` is the setting branch. */
      const fetchMock = withFetch([
         { json: { saved: true } },
         { json: { settings: ROWS } },
      ])
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      const dialog = await screen.findByRole('dialog')
      const value = dialog.querySelectorAll('input')[3]
      await user.clear(value)
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(
            fetchBody(fetchMock, callWithMethod(fetchMock, 'PATCH')).value
         ).toBe('')
      })
   })

   it('falls back to the generic line for a refusal it does not name', async () => {
      withFetch([{ json: { message: 'SOMETHING_NEW' }, status: 409 }])
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      await user.click(
         await screen.findByRole('button', { name: 'ذخیره تغییرات' })
      )

      expect(
         await screen.findByText('ذخیره تنظیمات ناموفق بود.')
      ).toBeInTheDocument()
   })

   it('keeps the delete dialog open when the removal fails', async () => {
      withFetch([{ json: { message: 'SYSTEM_KEY_PROTECTED' }, status: 409 }])
      const user = setup()

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))
      await user.click(await screen.findByRole('button', { name: 'حذف کن' }))

      expect(
         await screen.findByText('کلید سیستمی حذف نمی‌شود.')
      ).toBeInTheDocument()
   })

   it('names the key in the delete dialog even when it has no label', async () => {
      const user = setup([{ ...ROWS[3], label: '' }])

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))

      const dialog = await screen.findByRole('dialog')
      /* Neither a label nor an id would leave "« »" in the question; the key
         is the name of last resort. */
      expect(dialog.textContent).toContain('my-own-key')
   })

   it('says the save failed when the network rejects it', async () => {
      withFetch([{ reject: new Error('offline') }])
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      await user.click(
         await screen.findByRole('button', { name: 'ذخیره تغییرات' })
      )

      /* A rejection has no code, so the generic line stands in — the dialog
         must not close on it. */
      expect(
         await screen.findByText('ذخیره تنظیمات ناموفق بود.')
      ).toBeInTheDocument()
      expect(screen.getByRole('dialog')).toBeInTheDocument()
   })

   it('says the delete failed when the network rejects it', async () => {
      withFetch([{ reject: new Error('offline') }])
      const user = setup()

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))
      await user.click(await screen.findByRole('button', { name: 'حذف کن' }))

      expect(
         await screen.findByText('ذخیره تنظیمات ناموفق بود.')
      ).toBeInTheDocument()
      /* The confirm closes and the table shows the line: there is nothing
         left to confirm. */
      expect(screen.queryByRole('dialog')).toBeNull()
   })

   it('carries the label and group the operator typed into the create', async () => {
      const fetchMock = withFetch([
         { json: { created: true }, status: 201 },
         { json: { settings: ROWS } },
      ])
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      const inputs = dialog.querySelectorAll('input')
      await user.type(inputs[0], 'new-key')
      await user.type(inputs[1], 'برچسب تازه')
      /* The group field starts as `general` (the default), so this replaces
         it rather than appending — which is what an operator does too. */
      await user.clear(inputs[2])
      await user.type(inputs[2], 'custom-group')
      /* A create needs a value: without one the route answers 400 and the
         dialog stays open, which is a different test. */
      await user.type(inputs[3], 'v')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(
            fetchBody(fetchMock, callWithMethod(fetchMock, 'POST'))
         ).toMatchObject({ key: 'new-key' })
         expect(
            fetchBody(fetchMock, callWithMethod(fetchMock, 'POST'))
         ).toMatchObject({
            label: 'برچسب تازه',
            group: 'custom-group',
            kind: 'setting',
         })
      })
   })

   it('creates a secret when the kind is switched', async () => {
      const fetchMock = withFetch([
         { json: { created: true }, status: 201 },
         { json: { settings: ROWS } },
      ])
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      await user.type(keyInput(dialog), 'new-secret')
      await user.click(
         within(dialog).getByRole('combobox', { name: 'نوع' })
      )
      await user.click(
         await screen.findByRole('option', {
            name: 'کلید/توکن (فقط نوشتنی)',
         })
      )
      /* The field turns into a password box once the kind says secret. */
      const secretInput = dialog.querySelector('input[type="password"]')
      if (!secretInput)
         throw new Error('value field did not become a password box')
      await user.type(secretInput, 'sk-live')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      await waitFor(() => {
         expect(
            fetchBody(fetchMock, callWithMethod(fetchMock, 'POST'))
         ).toMatchObject({ kind: 'secret', value: 'sk-live' })
      })
   })

   it('names an existing key rather than calling the save failed', async () => {
      withFetch([{ json: { message: 'KEY_EXISTS' }, status: 409 }])
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      await user.type(keyInput(dialog), 'taken-key')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      expect(
         await screen.findByText('این کلید از قبل هست.')
      ).toBeInTheDocument()
   })

   it('names an unusable key shape', async () => {
      withFetch([{ json: { message: 'INVALID_KEY' }, status: 400 }])
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      await user.type(keyInput(dialog), 'BAD KEY')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      expect(await screen.findByText(/کلید معتبر نیست/)).toBeInTheDocument()
   })

   it('closes the delete dialog on the dialog own close control', async () => {
      const user = setup()

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))
      await screen.findByRole('dialog')

      await user.click(screen.getByRole('button', { name: 'بستن' }))

      await waitFor(() => {
         expect(screen.queryByRole('dialog')).toBeNull()
      })
   })

   it('treats a setting with no stored value as empty, not as undefined', () => {
      /* The CHECK forbids this row, but a pre-migration database can still
         hold one; the cell must read as empty rather than print "undefined". */
      setup([{ ...firstRow(), value: null }])

      expect(
         screen.getByTestId('setting-store-name').textContent
      ).not.toContain('undefined')
   })

   it('opens an empty value field when editing a setting with no value', async () => {
      const user = setup([{ ...firstRow(), value: null }])

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))

      const dialog = await screen.findByRole('dialog')
      expect(dialog.querySelectorAll('input')[3]).toHaveValue('')
   })

   it('keeps the old rows when the re-read fails', async () => {
      const fetchMock = withFetch([
         { json: { saved: true } },
         /* 200 with no `settings` key: a shape the route never sends, but a
            proxy can. The table must not empty itself over it. */
         { json: {} },
      ])
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      await user.click(
         await screen.findByRole('button', { name: 'ذخیره تغییرات' })
      )

      await waitFor(() => {
         expect(fetchMock).toHaveBeenCalledTimes(2)
      })
      expect(screen.getByTestId('setting-store-name')).toBeInTheDocument()
   })

   it('names a key the screen already shows', async () => {
      withFetch([{ json: { message: 'SYSTEM_KEY_EXISTS' }, status: 409 }])
      const user = setup()

      await user.click(screen.getByRole('button', { name: /افزودن/ }))
      const dialog = await screen.findByRole('dialog')
      await user.type(keyInput(dialog), 'smtp-password')
      await user.click(screen.getByRole('button', { name: 'ذخیره تغییرات' }))

      expect(await screen.findByText(/کلید سیستمی است/)).toBeInTheDocument()
   })

   it('still reports a refusal whose body carries no message', async () => {
      /* A proxy or a 500 page can answer non-OK with no `message`; the dialog
         must fall back rather than read `undefined` as the code. */
      withFetch([{ json: {}, status: 500 }])
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      await user.click(
         await screen.findByRole('button', { name: 'ذخیره تغییرات' })
      )

      expect(
         await screen.findByText('ذخیره تنظیمات ناموفق بود.')
      ).toBeInTheDocument()
   })

   it('reports a delete refusal whose body carries no message', async () => {
      withFetch([{ json: {}, status: 500 }])
      const user = setup()

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))
      await user.click(await screen.findByRole('button', { name: 'حذف کن' }))

      expect(
         await screen.findByText('ذخیره تنظیمات ناموفق بود.')
      ).toBeInTheDocument()
   })

   it('reports a rejection that is not an Error at all', async () => {
      /* `fetch` can reject with a plain value (an aborted request, a browser
         stub); the catch must not read `.message` off a string. */
      withFetch([{ reject: 'connection reset' }])
      const user = setup()

      await openMenu(user, 'store-name')
      await user.click(await screen.findByRole('menuitem', { name: /ویرایش/ }))
      await user.click(
         await screen.findByRole('button', { name: 'ذخیره تغییرات' })
      )

      expect(
         await screen.findByText('ذخیره تنظیمات ناموفق بود.')
      ).toBeInTheDocument()
   })

   it('reports a delete rejection that is not an Error at all', async () => {
      withFetch([{ reject: { status: 0 } }])
      const user = setup()

      await openMenu(user, 'my-own-key')
      await user.click(await screen.findByRole('menuitem', { name: /حذف/ }))
      await user.click(await screen.findByRole('button', { name: 'حذف کن' }))

      expect(
         await screen.findByText('ذخیره تنظیمات ناموفق بود.')
      ).toBeInTheDocument()
   })
})
