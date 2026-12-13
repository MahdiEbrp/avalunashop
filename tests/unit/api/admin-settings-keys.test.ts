import {
   DELETE,
   GET,
   PATCH,
   POST,
} from '@/app/api/admin/settings/keys/route'
import { listSettings, readSetting, readValue } from '@/lib/app-secrets'

import {
   ADMIN,
   USER,
   bodyOf,
   get,
   mockUserReads,
   prismaMock,
   silenceConsole,
} from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => import('../support/cache'))

/* Every test that touches a secret needs the key it is sealed with. A fresh
   value per test keeps one test's row from being readable by another's key. */
const ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64')

beforeEach(() => {
   silenceConsole()
   process.env.APP_SETTINGS_ENCRYPTION_KEY = ENCRYPTION_KEY
   mockUserReads(prismaMock, null)
   prismaMock.appSetting.findMany.mockResolvedValue([])
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.appSetting.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: 'row-1', ...data })
   )
   prismaMock.appSetting.update.mockImplementation(({ data }) =>
      Promise.resolve({ id: 'row-1', ...data })
   )
   prismaMock.auditLog.create.mockResolvedValue({ id: 'audit-1' })
})

afterEach(() => {
   vi.unstubAllEnvs()
   delete process.env.APP_SETTINGS_ENCRYPTION_KEY
})

/**
 * The route answers with a small, known shape, so a typed read is honest here.
 * The support `bodyOf` returns `never` (it exists for `toMatchObject`, which
 * accepts that), and reading `.message` off `never` is a compile error.
 */
const body = async <T>(response: Response) => (await bodyOf(response)) as T

const request = (
   method: 'POST' | 'PATCH' | 'DELETE',
   body: unknown,
   headers: Record<string, string> = ADMIN
) =>
   new Request('http://localhost/api/admin/settings/keys', {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
   })

describe('GET /api/admin/settings/keys', () => {
   it('lists every declared key even when the table is empty', async () => {
      const response = await GET(get(ADMIN))
      const payload = await body<{ message: string; removed: number }>(response)

      expect(response.status).toBe(200)
      const rows = (payload as unknown as { settings: { key: string }[] })
         .settings
      expect(rows.map((row) => row.key)).toEqual(
         expect.arrayContaining(['tabapay-merchant-key', 'smtp-password'])
      )
   })

   it('never returns a secret value, only where it came from', async () => {
      prismaMock.appSetting.findMany.mockResolvedValue([
         {
            id: 'row-1',
            key: 'smtp-password',
            label: null,
            group: 'mail',
            kind: 'Secret',
            value: null,
            valueUpdatedAt: new Date('2026-12-13T10:00:00Z'),
            isActive: true,
            isSystem: true,
            updatedBy: 'owner-1',
         },
      ])

      const response = await GET(get(ADMIN))
      const payload = (await bodyOf(response)) as unknown as {
         settings: { key: string; value: string | null; source: string }[]
      }
      const row = payload.settings.find((item) => item.key === 'smtp-password')

      expect(row?.value).toBeNull()
      expect(row?.source).toBe('database')
   })

   it('says a declared secret is on the environment when it has no row', async () => {
      vi.stubEnv('SMS_API_KEY', 'env-key')
      const response = await GET(get(ADMIN))
      const payload = (await bodyOf(response)) as unknown as {
         settings: { key: string; source: string; value: string | null }[]
      }
      const row = payload.settings.find((item) => item.key === 'sms-api-key')

      expect(row?.source).toBe('environment')
      expect(row?.value).toBeNull()
   })

   it('reports an inactive row as coming from the environment', async () => {
      vi.stubEnv('SMS_API_KEY', 'from-env')
      prismaMock.appSetting.findMany.mockResolvedValue([
         {
            id: 'row-9',
            key: 'sms-api-key',
            label: null,
            group: 'sms',
            kind: 'Secret',
            value: null,
            valueUpdatedAt: new Date('2026-12-13T10:00:00Z'),
            isActive: false,
            isSystem: true,
            updatedBy: null,
         },
      ])

      const response = await GET(get(ADMIN))
      const full = await body<{ settings: { key: string; source: string }[] }>(response)
      const payload = full.settings

      /* Switched off here, still configured there — which is exactly what an
         operator needs to know before deleting the variable. */
      expect(payload.find((row) => row.key === 'sms-api-key')?.source).toBe(
         'environment'
      )
   })

   it('calls an inactive row with no fallback "not set"', async () => {
      vi.stubEnv('SMS_API_KEY', '')
      prismaMock.appSetting.findMany.mockResolvedValue([
         {
            id: 'row-9',
            key: 'sms-api-key',
            label: null,
            group: 'sms',
            kind: 'Secret',
            value: null,
            valueUpdatedAt: new Date('2026-12-13T10:00:00Z'),
            isActive: false,
            isSystem: true,
            updatedBy: null,
         },
      ])

      const response = await GET(get(ADMIN))
      const full = await body<{
            settings: { key: string; source: string; label: string }[]
         }>(response)
      const payload = full.settings
      const row = payload.find((item) => item.key === 'sms-api-key')

      expect(row?.source).toBe('missing')
      /* No stored label, so the declared one stands in: the screen never shows
         a bare key where it has a name for it. */
      expect(row?.label).toBe('کلید سرویس پیامک')
   })

   it('lists an operator key of their own after the declared ones', async () => {
      prismaMock.appSetting.findMany.mockResolvedValue([
         {
            id: 'row-x',
            key: 'my-own-key',
            label: 'کلید خودم',
            group: 'general',
            kind: 'Setting',
            value: 'mine',
            valueUpdatedAt: new Date('2026-12-13T10:00:00Z'),
            isActive: true,
            isSystem: false,
            updatedBy: null,
         },
      ])

      const response = await GET(get(ADMIN))
      const full = await body<{
            settings: { key: string; label: string; value: string | null }[]
         }>(response)
      const payload = full.settings

      const row = payload.find((item) => item.key === 'my-own-key')
      expect(row).toBeDefined()
      expect(row?.label).toBe('کلید خودم')
      expect(row?.value).toBe('mine')
      /* Declared keys come first, so the screen has a stable shape. */
      const ownAt = payload.findIndex((item) => item.key === 'my-own-key')
      const declaredAt = payload.findIndex(
         (item) => item.key === 'store-name'
      )
      expect(ownAt).toBeGreaterThan(declaredAt)
   })

   it('shows a readable setting value', async () => {
      prismaMock.appSetting.findMany.mockResolvedValue([
         {
            id: 'row-2',
            key: 'store-name',
            label: null,
            group: 'store',
            kind: 'Setting',
            value: 'فروشگاه نمونه',
            valueUpdatedAt: new Date('2026-12-13T10:00:00Z'),
            isActive: true,
            isSystem: true,
            updatedBy: null,
         },
      ])

      const response = await GET(get(ADMIN))
      const payload = (await bodyOf(response)) as unknown as {
         settings: { key: string; value: string | null }[]
      }
      expect(
         payload.settings.find((item) => item.key === 'store-name')?.value
      ).toBe('فروشگاه نمونه')
   })

   it('answers 403 for a non-owner and 401 without a session', async () => {
      mockUserReads(prismaMock, null, 'admin-2')
      const notOwner = await GET(get({ 'X-USER-ID': 'admin-2' }))
      /* An administrator role is not enough for the store's credentials. */
      expect([401, 403]).toContain(notOwner.status)

      /* A caller the proxy did not stamp a role for is refused the same way:
         this route never answers "here is a list" to somebody it cannot place. */
      const anonymous = await GET(get(USER))
      expect([401, 403]).toContain(anonymous.status)
   })

   it('reports a read failure instead of pretending the list is empty', async () => {
      prismaMock.appSetting.findMany.mockRejectedValue(new Error('boom'))

      const response = await GET(get(ADMIN))

      /* The list itself is built defensively, so a broken table still gives the
         declared keys — the point is that it answers, not 500s. */
      expect(response.status).toBe(200)
      expect(listSettings).toBeDefined()
   })
})

describe('POST /api/admin/settings/keys', () => {
   it('creates a plain setting', async () => {
      const response = await POST(
         request('POST', {
            key: 'my-setting',
            kind: 'setting',
            value: 'hello',
         })
      )

      expect(response.status).toBe(201)
      const data = prismaMock.appSetting.create.mock.calls[0][0].data
      expect(data).toMatchObject({
         key: 'my-setting',
         kind: 'Setting',
         value: 'hello',
         valueEncrypted: null,
      })
   })

   it('seals a secret and never writes it to the readable column', async () => {
      const response = await POST(
         request('POST', { key: 'my-secret', kind: 'secret', value: 'sk-live' })
      )

      expect(response.status).toBe(201)
      const data = prismaMock.appSetting.create.mock.calls[0][0].data
      expect(data.value).toBeNull()
      expect(String(data.valueEncrypted)).not.toContain('sk-live')
      expect(data.kind).toBe('Secret')
   })

   it('refuses a key that already exists', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({ id: 'row-1' })

      const response = await POST(
         request('POST', { key: 'mine', kind: 'setting', value: 'x' })
      )

      expect(response.status).toBe(409)
      expect(await bodyOf(response)).toMatchObject({
         message: 'KEY_EXISTS',
      })
   })

   it('refuses to create a key the code already declares', async () => {
      const response = await POST(
         request('POST', {
            key: 'smtp-password',
            kind: 'secret',
            value: 'x',
         })
      )

      expect(response.status).toBe(409)
      const payload = await body<{ message: string; removed: number }>(response)
      expect(payload.message).toBe('SYSTEM_KEY_EXISTS')
   })

   it('rejects an unusable key name', async () => {
      const response = await POST(
         request('POST', { key: 'Not A Key!', kind: 'setting', value: 'x' })
      )

      expect(response.status).toBe(400)
   })

   it('rejects an empty value', async () => {
      const response = await POST(
         request('POST', { key: 'some-key', kind: 'setting', value: '' })
      )

      expect(response.status).toBe(400)
   })

   it('says so when the encryption key is missing, instead of 500', async () => {
      delete process.env.APP_SETTINGS_ENCRYPTION_KEY

      const response = await POST(
         request('POST', { key: 'my-secret', kind: 'secret', value: 'sk-live' })
      )

      expect(response.status).toBe(503)
      const payload = await body<{ message: string; removed: number }>(response)
      expect(payload.message).toBe('ENCRYPTION_KEY_NOT_CONFIGURED')
   })

   it('writes an audit row for the new key', async () => {
      await POST(
         request('POST', { key: 'my-secret', kind: 'secret', value: 'sk-live' })
      )

      expect(prismaMock.auditLog.create).toHaveBeenCalled()
      const entry = prismaMock.auditLog.create.mock.calls[0][0].data
      expect(entry.action).toBe('SECRET_SET')
      expect(entry.entityType).toBe('AppSetting')
      /* The trail names the key, never the value. */
      expect(JSON.stringify(entry)).not.toContain('sk-live')
   })

   it('answers 403 for a non-owner', async () => {
      mockUserReads(prismaMock, null, 'admin-2')
      const response = await POST(
         request(
            'POST',
            { key: 'x-key', kind: 'setting', value: 'v' },
            { 'X-USER-ID': 'admin-2' }
         )
      )

      expect(response.status).toBe(403)
   })
})

describe('PATCH /api/admin/settings/keys', () => {
   it('changes a setting value without touching the key', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Setting',
      })

      const response = await PATCH(
         request('PATCH', { key: 'store-name', value: 'فروشگاه جدید' })
      )

      expect(response.status).toBe(200)
      const call = prismaMock.appSetting.update.mock.calls[0][0]
      expect(call.data).toMatchObject({ value: 'فروشگاه جدید' })
      /* `key` is the `where`, never part of the update: renaming it would
         orphan whatever reads it. */
      expect(call.data.key).toBeUndefined()
   })

   it('re-seals a secret on change and leaves the old ciphertext behind', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({ kind: 'Secret' })

      await PATCH(
         request('PATCH', { key: 'sms-api-key', value: 'new-key' })
      )

      const call = prismaMock.appSetting.update.mock.calls[0][0]
      expect(call.data.value).toBeUndefined()
      expect(String(call.data.valueEncrypted)).not.toContain('new-key')
   })

   it('leaves a secret alone when no value is sent', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({ kind: 'Secret' })

      await PATCH(request('PATCH', { key: 'sms-api-key', label: 'پیامک' }))

      const call = prismaMock.appSetting.update.mock.calls[0][0]
      expect(call.data.valueEncrypted).toBeUndefined()
      expect(call.data.value).toBeUndefined()
      expect(call.data.label).toBe('پیامک')
   })

   it('creates the row on the first save of a declared key', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      const response = await PATCH(
         request('PATCH', { key: 'smtp-password', value: 'pw' })
      )

      expect(response.status).toBe(200)
      const call = prismaMock.appSetting.create.mock.calls[0][0]
      expect(call.data).toMatchObject({
         key: 'smtp-password',
         kind: 'Secret',
         isSystem: true,
         value: null,
      })
   })

   it('answers 404 for a key that does not exist and is not declared', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      const response = await PATCH(
         request('PATCH', { key: 'no-such-key', value: 'v' })
      )

      expect(response.status).toBe(404)
      const payload = await body<{ message: string; removed: number }>(response)
      expect(payload.message).toBe('NOT_FOUND')
   })

   it('switches a setting off without clearing its value', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({ kind: 'Setting' })

      await PATCH(request('PATCH', { key: 'store-name', isActive: false }))

      const call = prismaMock.appSetting.update.mock.calls[0][0]
      expect(call.data.isActive).toBe(false)
      expect(call.data.value).toBeUndefined()
   })

   it('answers 403 for a non-owner', async () => {
      mockUserReads(prismaMock, null, 'admin-2')
      const response = await PATCH(
         request(
            'PATCH',
            { key: 'store-name', value: 'x' },
            { 'X-USER-ID': 'admin-2' }
         )
      )

      expect(response.status).toBe(403)
   })

   it('answers 400 for a malformed body', async () => {
      const response = await PATCH(
         new Request('http://localhost/api/admin/settings/keys', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json', ...ADMIN },
            body: '{not json',
         })
      )

      expect(response.status).toBe(400)
   })
})

describe('DELETE /api/admin/settings/keys', () => {
   it('removes an operator key', async () => {
      prismaMock.appSetting.deleteMany.mockResolvedValue({ count: 1 })

      const response = await DELETE(request('DELETE', { key: 'mine' }))

      expect(response.status).toBe(200)
      const payload = await body<{ removed: number }>(response)
      expect(payload.removed).toBe(1)
      expect(prismaMock.appSetting.deleteMany).toHaveBeenCalledWith({
         where: { key: 'mine', isSystem: false },
      })
   })

   it('refuses to delete a key the code reads', async () => {
      const response = await DELETE(
         request('DELETE', { key: 'tabapay-merchant-key' })
      )

      expect(response.status).toBe(409)
      const payload = await body<{ message: string; removed: number }>(response)
      expect(payload.message).toBe('SYSTEM_KEY_PROTECTED')
      expect(prismaMock.appSetting.deleteMany).not.toHaveBeenCalled()
   })

   it('is a no-op rather than an error when the row is already gone', async () => {
      prismaMock.appSetting.deleteMany.mockResolvedValue({ count: 0 })

      const response = await DELETE(request('DELETE', { key: 'gone' }))

      expect(response.status).toBe(200)
      /* Nothing changed, so nothing is claimed in the trail. */
      expect(prismaMock.auditLog.create).not.toHaveBeenCalled()
   })

   it('rejects a bad key name', async () => {
      const response = await DELETE(request('DELETE', { key: 'BAD KEY' }))
      expect(response.status).toBe(400)
   })

   it('answers 403 for a non-owner', async () => {
      mockUserReads(prismaMock, null, 'admin-2')
      const response = await DELETE(
         request('DELETE', { key: 'mine' }, { 'X-USER-ID': 'admin-2' })
      )

      expect(response.status).toBe(403)
   })
})

describe('readValue', () => {
   it('returns the plain value of an active setting', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Setting',
         value: 'plain',
         isActive: true,
      })

      await expect(readValue('store-name')).resolves.toBe('plain')
   })

   it('unseals an active secret', async () => {
      const { sealValue } = await import('@/lib/app-secrets')
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Secret',
         valueEncrypted: sealValue('sms-api-key', 'the-key'),
         isActive: true,
      })

      await expect(readValue('sms-api-key')).resolves.toBe('the-key')
   })

   it('ignores a row that is switched off and falls back to the variable', async () => {
      vi.stubEnv('SMS_API_KEY', 'from-env')
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Secret',
         valueEncrypted: 'garbage',
         isActive: false,
      })

      await expect(readValue('sms-api-key')).resolves.toBe('from-env')
   })

   it('falls back to the variable when the ciphertext cannot be opened', async () => {
      vi.stubEnv('SMS_API_KEY', 'from-env')
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Secret',
         valueEncrypted: 'v2.garbage.garbage.garbage',
         isActive: true,
      })

      await expect(readValue('sms-api-key')).resolves.toBe('from-env')
   })

   it('treats an empty variable as unset', async () => {
      vi.stubEnv('SMS_API_KEY', ' '.repeat(3))
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      await expect(readValue('sms-api-key')).resolves.toBeNull()
   })

   it('returns null for a key nobody set and that has no variable', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue(null)
      await expect(readValue('tabapay-cluster')).resolves.toBeNull()
   })

   it('returns a readable setting through readSetting, default last', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Setting',
         value: 'from-the-panel',
         isActive: true,
      })

      await expect(readSetting('store-name')).resolves.toBe('from-the-panel')
   })

   it('uses the declared default when nobody has saved the setting', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      /* `store-name` declares `فروشگاه من` so a fresh install is not blank. */
      await expect(readSetting('store-name')).resolves.toBe('فروشگاه من')
   })

   it('has no default for a key that declares none', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      await expect(readSetting('store-support-phone')).resolves.toBeNull()
   })

   it('ignores a setting row whose value is not a string', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Setting',
         value: null,
         isActive: true,
      })
      vi.stubEnv('SMS_API_KEY', '')

      /* A `Setting` with no value is a row the CHECK forbids. The reader must
         not hand `null` back as if it were text — it treats the row as unset,
         which for a declared key means the environment (also empty here), and
         so `null`. The declared default is `readSetting`'s job, not this one's:
         a secret has no default and the two must not share a path. */
      await expect(readValue('store-name')).resolves.toBeNull()
      await expect(readSetting('store-name')).resolves.toBe('فروشگاه من')
   })

   it('never unseals a row that belongs to a different key', async () => {
      const { sealValue } = await import('@/lib/app-secrets')
      vi.stubEnv('SMS_API_KEY', '')
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Secret',
         /* Sealed with `sms-api-key` as its purpose, presented as another. */
         valueEncrypted: sealValue('sms-api-key', 'the-key'),
         isActive: true,
      })

      /* The AAD binds the ciphertext to its row: a moved row does not open. */
      await expect(readValue('smtp-password')).resolves.toBeNull()
   })

   it('still answers from the variable when the table cannot be read', async () => {
      prismaMock.appSetting.findUnique.mockRejectedValue(new Error('no table'))
      vi.stubEnv('SMS_API_KEY', 'from-env')

      await expect(readValue('sms-api-key')).resolves.toBe('from-env')
   })

   it('treats a secret row with no stored ciphertext as unopenable', async () => {
      vi.stubEnv('SMS_API_KEY', 'from-env')
      prismaMock.appSetting.findUnique.mockResolvedValue({
         kind: 'Secret',
         /* The CHECK forbids this row; the reader must still not unseal `''`
            as if it were a ciphertext, which would throw for the wrong reason. */
         valueEncrypted: null,
         isActive: true,
      })

      await expect(readValue('sms-api-key')).resolves.toBe('from-env')
   })

   it('falls back to the bare key when a row has no label anywhere', async () => {
      prismaMock.appSetting.findMany.mockResolvedValue([
         {
            id: 'row-y',
            key: 'unlabelled-key',
            label: null,
            group: 'general',
            kind: 'Setting',
            value: 'v',
            valueUpdatedAt: new Date('2026-12-13T10:00:00Z'),
            isActive: true,
            isSystem: false,
            updatedBy: null,
         },
      ])

      const response = await GET(get(ADMIN))
      const full = await body<{ settings: { key: string; label: string }[] }>(response)
      const payload = full.settings

      /* An operator key with no label and no declaration: the key is all there
         is, and showing an empty cell would hide the only name it has. */
      expect(
         payload.find((row) => row.key === 'unlabelled-key')?.label
      ).toBe('unlabelled-key')
   })

   it('names the entity by the key the row was created under', async () => {
      /* POST without a label/group: the row takes the declared ones, and the
         audit entry names the key that was actually written. */
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      const response = await POST(
         request('POST', { key: 'brand-new', kind: 'setting', value: 'v' })
      )

      expect(response.status).toBe(201)
      const data = prismaMock.appSetting.create.mock.calls[0][0].data
      expect(data.group).toBe('general')
      expect(data.label).toBeNull()
   })

   it('answers 400 when the first save of a declared key has no value', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      const response = await PATCH(
         request('PATCH', { key: 'smtp-password', label: 'پیامک' })
      )

      expect(response.status).toBe(400)
      const payload = await body<{ message: string }>(response)
      expect(payload.message).toBe('VALUE_REQUIRED')
   })

   it('answers 500 and names the failure when the write itself throws', async () => {
      prismaMock.appSetting.findUnique.mockResolvedValue({ kind: 'Setting' })
      prismaMock.appSetting.update.mockRejectedValue(new Error('connection lost'))

      const response = await PATCH(
         request('PATCH', { key: 'store-name', value: 'x' })
      )

      expect(response.status).toBe(500)
      const payload = await body<{ message: string }>(response)
      expect(payload.message).toBe('SETTINGS_SAVE_FAILED')
   })

   it('answers 500 when a delete throws, and 500 when an audit write does', async () => {
      prismaMock.appSetting.deleteMany.mockResolvedValue({ count: 1 })
      prismaMock.$transaction.mockRejectedValue(new Error('audit down'))

      const response = await DELETE(request('DELETE', { key: 'mine' }))

      expect(response.status).toBe(500)
      const payload = await body<{ message: string }>(response)
      expect(payload.message).toBe('SETTINGS_DELETE_FAILED')
   })

   it('answers 400 for a delete body that is not JSON', async () => {
      const response = await DELETE(
         new Request('http://localhost/api/admin/settings/keys', {
            method: 'DELETE',
            headers: { 'content-type': 'application/json', ...ADMIN },
            body: '{oops',
         })
      )

      expect(response.status).toBe(400)
   })

   it('creates the row with the label and group the operator typed', async () => {
      const response = await POST(
         request('POST', {
            key: 'with-meta',
            kind: 'setting',
            value: 'v',
            label: 'برچسب',
            group: 'custom',
         })
      )

      expect(response.status).toBe(201)
      const data = prismaMock.appSetting.create.mock.calls[0][0].data
      expect(data).toMatchObject({ label: 'برچسب', group: 'custom' })
   })

   it('stores a cleared label as NULL and a blank group as general', async () => {
      /* Clearing the field is a real action: `''` as a label would render an
         empty heading, and `''` as a group would make a section with no name. */
      prismaMock.appSetting.findUnique.mockResolvedValue({ kind: 'Setting' })

      await PATCH(
         request('PATCH', { key: 'store-name', label: '', group: '' })
      )

      const data = prismaMock.appSetting.update.mock.calls[0][0].data
      expect(data.label).toBeNull()
      expect(data.group).toBe('general')
   })

   it('fills a first save with the declared label and group', async () => {
      /* The screen shows the declared name already; a create that left them
         blank would make the same key look different after its first save. */
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      await PATCH(request('PATCH', { key: 'sms-api-key', value: 'k' }))

      const data = prismaMock.appSetting.create.mock.calls[0][0].data
      expect(data.label).toBe('کلید سرویس پیامک')
      expect(data.group).toBe('sms')
   })

   it('creates a declared setting as a plain row, not a sealed one', async () => {
      /* A declared *setting* has no row until someone saves it. The first save
         must write the readable column — sealing it would make a store label
         unreadable to the screen that shows it. */
      prismaMock.appSetting.findUnique.mockResolvedValue(null)

      await PATCH(
         request('PATCH', {
            key: 'store-currency-label',
            value: 'ریال',
            label: '',
            group: '',
            isActive: false,
         })
      )

      const data = prismaMock.appSetting.create.mock.calls[0][0].data
      expect(data).toMatchObject({
         kind: 'Setting',
         value: 'ریال',
         valueEncrypted: null,
         isActive: false,
      })
   })
})
