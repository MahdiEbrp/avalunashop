/**
 * The «ایمیل و پیامک» endpoint: masked reads, sealed writes, and the
 * test-before-send gate enforced server-side (a send re-tests first, so
 * skipping the wizard step cannot deliver anything).
 */
import { GET, POST, PUT } from '@/app/api/admin/settings/email-sms/route'
import { sealValue } from '@/lib/app-secrets'
import { resolveMailConfig } from '@/lib/providers/email'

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

const transport = vi.hoisted(() => ({
   verify: vi.fn(),
   sendMail: vi.fn(),
}))
vi.mock('nodemailer', () => ({
   default: { createTransport: () => transport },
}))

const ENCRYPTION_KEY = Buffer.alloc(32, 9).toString('base64')
const EMAIL_CONFIG = {
   host: 'mail.example.com',
   port: 465,
   secure: true,
   user: 'shop@example.com',
   password: 'smtp-secret-value',
   fromName: 'آوالونا شاپ',
   fromAddress: 'no-reply@example.com',
}
const SMS_CONFIG = {
   provider: 'sms.ir',
   sender: '3000123456',
   apiKey: 'sms-secret-value',
}

const request = (method: 'PUT' | 'POST', body: unknown, headers = ADMIN) =>
   new Request('http://localhost/api/admin/settings/email-sms', {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
   })

const body = async <T>(response: Response) => (await bodyOf(response)) as T

/** Answers sms.ir calls from a queue, in order. */
function smsFetch(answers: { status: number; body: unknown }[]) {
   const fetchMock = vi.fn(() => {
      const answer = answers.shift() ?? { status: 500, body: null }
      return Promise.resolve({
         status: answer.status,
         ok: answer.status >= 200 && answer.status < 300,
         json: () => Promise.resolve(answer.body),
      })
   })
   vi.stubGlobal('fetch', fetchMock)
   return fetchMock
}

beforeEach(() => {
   silenceConsole()
   process.env.APP_SETTINGS_ENCRYPTION_KEY = ENCRYPTION_KEY
   delete process.env.MAIL_SMTP_PASS
   delete process.env.SMS_API_KEY
   mockUserReads(prismaMock, null)
   prismaMock.mailSetting.findUnique.mockResolvedValue(null)
   prismaMock.mailSetting.upsert.mockResolvedValue({ id: 'default' })
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.appSetting.upsert.mockResolvedValue({ id: 'row-1' })
   prismaMock.auditLog.create.mockResolvedValue({ id: 'audit-1' })
   transport.verify.mockReset().mockResolvedValue(true)
   transport.sendMail
      .mockReset()
      .mockResolvedValue({ rejected: [], response: '250 OK' })
   vi.unstubAllGlobals()
})

afterEach(() => {
   delete process.env.APP_SETTINGS_ENCRYPTION_KEY
   vi.unstubAllGlobals()
})

describe('GET /api/admin/settings/email-sms', () => {
   it('refuses a non-owner', async () => {
      const response = await GET(get(USER))
      expect(response.status).toBe(403)
   })

   it('reports secrets as configured-or-not, never their value', async () => {
      prismaMock.mailSetting.findUnique.mockResolvedValue({
         mode: 'Live',
         service: null,
         host: 'mail.example.com',
         port: 465,
         secure: true,
         user: 'shop@example.com',
         passwordEncrypted: null,
      })
      prismaMock.appSetting.findUnique.mockImplementation(
         ({ where }: { where: { key: string } }) =>
            Promise.resolve(
               where.key === 'smtp-password' || where.key === 'sms-api-key'
                  ? {
                       key: where.key,
                       kind: 'Secret',
                       value: null,
                       valueEncrypted: sealValue(
                          where.key,
                          'stored-secret-value'
                       ),
                       isActive: true,
                    }
                  : null
            )
      )

      const response = await GET(get(ADMIN))
      const payload = await body<{
         email: { host: string; passwordConfigured: boolean }
         sms: { apiKeyConfigured: boolean; provider: string }
      }>(response)

      expect(response.status).toBe(200)
      expect(payload.email.host).toBe('mail.example.com')
      expect(payload.email.passwordConfigured).toBe(true)
      expect(payload.sms.apiKeyConfigured).toBe(true)
      expect(payload.sms.provider).toBe('sms.ir')
      expect(JSON.stringify(payload)).not.toContain('stored-secret-value')
   })
})

describe('PUT /api/admin/settings/email-sms', () => {
   it('seals the SMTP password into AppSetting and audits without it', async () => {
      const response = await PUT(
         request('PUT', { channel: 'email', config: EMAIL_CONFIG })
      )
      expect(response.status).toBe(200)

      const upserts = prismaMock.appSetting.upsert.mock.calls.map(
         (call) => call[0]
      )
      const passwordRow = upserts.find(
         (call) => call.where.key === 'smtp-password'
      )
      expect(passwordRow.create.kind).toBe('Secret')
      expect(passwordRow.create.value).toBeNull()
      expect(passwordRow.create.valueEncrypted).toBeTruthy()
      expect(passwordRow.create.valueEncrypted).not.toContain(
         'smtp-secret-value'
      )

      const mailUpsert = prismaMock.mailSetting.upsert.mock.calls[0][0]
      expect(mailUpsert.update.host).toBe('mail.example.com')
      /* The row's older sealed copy is cleared so one credential wins. */
      expect(mailUpsert.update.passwordEncrypted).toBeNull()

      const audit = prismaMock.auditLog.create.mock.calls[0][0]
      expect(JSON.stringify(audit)).not.toContain('smtp-secret-value')
      expect(audit.data.metadata.rotated).toBe(true)
   })

   it('seals the SMS API key and keeps it out of the audit row', async () => {
      const response = await PUT(
         request('PUT', { channel: 'sms', config: SMS_CONFIG })
      )
      expect(response.status).toBe(200)

      const upserts = prismaMock.appSetting.upsert.mock.calls.map(
         (call) => call[0]
      )
      const keyRow = upserts.find((call) => call.where.key === 'sms-api-key')
      expect(keyRow.create.kind).toBe('Secret')
      expect(keyRow.create.value).toBeNull()
      expect(keyRow.create.valueEncrypted).not.toContain('sms-secret-value')

      const audit = prismaMock.auditLog.create.mock.calls[0][0]
      expect(JSON.stringify(audit)).not.toContain('sms-secret-value')
   })

   it('rejects an invalid host and an unknown provider', async () => {
      const badHost = await PUT(
         request('PUT', {
            channel: 'email',
            config: { ...EMAIL_CONFIG, host: 'not a host!' },
         })
      )
      expect(badHost.status).toBe(400)

      const badProvider = await PUT(
         request('PUT', {
            channel: 'sms',
            config: { ...SMS_CONFIG, provider: 'other' },
         })
      )
      expect(badProvider.status).toBe(400)
   })
})

describe('POST email test and send', () => {
   it('tests the typed configuration without sending', async () => {
      const response = await POST(
         request('POST', {
            channel: 'email',
            action: 'test',
            config: EMAIL_CONFIG,
         })
      )
      const payload = await body<{ ok: boolean }>(response)

      expect(response.status).toBe(200)
      expect(payload.ok).toBe(true)
      expect(transport.verify).toHaveBeenCalledOnce()
      expect(transport.sendMail).not.toHaveBeenCalled()
   })

   it('reports an authentication failure as a failure', async () => {
      transport.verify.mockRejectedValue(
         Object.assign(new Error('auth'), { code: 'EAUTH' })
      )
      const response = await POST(
         request('POST', {
            channel: 'email',
            action: 'test',
            config: EMAIL_CONFIG,
         })
      )
      const payload = await body<{ ok: boolean; error: string }>(response)

      expect(response.status).toBe(502)
      expect(payload).toMatchObject({ ok: false, error: 'SMTP_AUTH_FAILED' })
   })

   it('sends only after the server-side re-test passes', async () => {
      const response = await POST(
         request('POST', {
            channel: 'email',
            action: 'send',
            config: EMAIL_CONFIG,
            message: {
               to: 'customer@example.com',
               subject: 'سلام',
               body: 'متن پیام',
            },
         })
      )
      expect(response.status).toBe(200)
      expect(transport.verify).toHaveBeenCalledOnce()
      expect(transport.sendMail).toHaveBeenCalledOnce()
      const sent = transport.sendMail.mock.calls[0][0]
      expect(sent.from).toEqual({
         name: 'آوالونا شاپ',
         address: 'no-reply@example.com',
      })
      expect(sent.to).toBe('customer@example.com')
      expect(sent.text).toBe('متن پیام')
   })

   it('refuses to send when the re-test fails, even if asked directly', async () => {
      transport.verify.mockRejectedValue(
         Object.assign(new Error('down'), { code: 'ECONNECTION' })
      )
      const response = await POST(
         request('POST', {
            channel: 'email',
            action: 'send',
            config: EMAIL_CONFIG,
            message: {
               to: 'customer@example.com',
               subject: 'سلام',
               body: 'متن پیام',
            },
         })
      )
      const payload = await body<{ ok: boolean; error: string }>(response)

      expect(response.status).toBe(502)
      expect(payload.error).toBe('SMTP_CONNECTION_FAILED')
      expect(transport.sendMail).not.toHaveBeenCalled()
   })

   it('rejects an invalid recipient', async () => {
      const response = await POST(
         request('POST', {
            channel: 'email',
            action: 'send',
            config: EMAIL_CONFIG,
            message: { to: 'not-an-email', subject: 'x', body: 'y' },
         })
      )
      expect(response.status).toBe(400)
      expect(transport.sendMail).not.toHaveBeenCalled()
   })
})

describe('POST sms test and send', () => {
   it('tests the key against the credit endpoint and reports credit', async () => {
      const fetchMock = smsFetch([
         { status: 200, body: { status: 1, data: 12_500 } },
      ])
      const response = await POST(
         request('POST', { channel: 'sms', action: 'test', config: SMS_CONFIG })
      )
      const payload = await body<{ ok: boolean; credit: number }>(response)

      expect(response.status).toBe(200)
      expect(payload).toMatchObject({ ok: true, credit: 12_500 })
      const [url, init] = fetchMock.mock.calls[0] as unknown as [
         string,
         { headers: Record<string, string> },
      ]
      expect(url).toBe('https://api.sms.ir/v1/credit')
      expect(init.headers['X-API-KEY']).toBe('sms-secret-value')
   })

   it('reports a rejected key', async () => {
      smsFetch([{ status: 401, body: { status: 0 } }])
      const response = await POST(
         request('POST', { channel: 'sms', action: 'test', config: SMS_CONFIG })
      )
      const payload = await body<{ ok: boolean; error: string }>(response)

      expect(response.status).toBe(502)
      expect(payload).toMatchObject({ ok: false, error: 'SMS_AUTH_FAILED' })
   })

   it('sends free text from the sender line after the re-test', async () => {
      const fetchMock = smsFetch([
         { status: 200, body: { status: 1, data: 900 } },
         { status: 200, body: { status: 1, data: { messageId: 1 } } },
      ])
      const response = await POST(
         request('POST', {
            channel: 'sms',
            action: 'send',
            config: SMS_CONFIG,
            message: {
               to: '09123456789',
               subject: 'آوالونا شاپ',
               body: 'سفارش شما ارسال شد.',
            },
         })
      )
      expect(response.status).toBe(200)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      const [url, init] = fetchMock.mock.calls[1] as unknown as [
         string,
         { body: string },
      ]
      expect(url).toBe('https://api.sms.ir/v1/send/bulk')
      expect(JSON.parse(init.body)).toEqual({
         lineNumber: 3_000_123_456,
         messageTexts: ['آوالونا شاپ\nسفارش شما ارسال شد.'],
         mobiles: ['09123456789'],
      })
   })

   it('refuses to send when the re-test fails', async () => {
      const fetchMock = smsFetch([{ status: 401, body: { status: 0 } }])
      const response = await POST(
         request('POST', {
            channel: 'sms',
            action: 'send',
            config: SMS_CONFIG,
            message: { to: '09123456789', subject: 'x', body: 'y' },
         })
      )
      expect(response.status).toBe(502)
      /* Only the credit check ran; the bulk send was never attempted. */
      expect(fetchMock).toHaveBeenCalledOnce()
   })
})

describe('resolveMailConfig precedence', () => {
   it('prefers the stored account and sealed secret over the environment', async () => {
      process.env.MAIL_SMTP_HOST = 'env.example.com'
      process.env.MAIL_SMTP_USER = 'env@example.com'
      process.env.MAIL_SMTP_PASS = 'env-password'
      prismaMock.mailSetting.findUnique.mockResolvedValue({
         mode: 'Live',
         service: null,
         host: 'mail.example.com',
         port: 587,
         secure: false,
         user: 'shop@example.com',
         passwordEncrypted: null,
      })
      prismaMock.appSetting.findUnique.mockImplementation(
         ({ where }: { where: { key: string } }) => {
            if (where.key === 'smtp-password') {
               return Promise.resolve({
                  key: where.key,
                  kind: 'Secret',
                  value: null,
                  valueEncrypted: sealValue(where.key, 'stored-password'),
                  isActive: true,
               })
            }
            if (where.key === 'mail-from-name') {
               return Promise.resolve({
                  key: where.key,
                  kind: 'Setting',
                  value: 'آوالونا شاپ',
                  valueEncrypted: null,
                  isActive: true,
               })
            }
            return Promise.resolve(null)
         }
      )

      const configuration = await resolveMailConfig()
      expect(configuration).toMatchObject({
         host: 'mail.example.com',
         user: 'shop@example.com',
         pass: 'stored-password',
         source: 'database',
         fromName: 'آوالونا شاپ',
      })

      delete process.env.MAIL_SMTP_HOST
      delete process.env.MAIL_SMTP_USER
      delete process.env.MAIL_SMTP_PASS
   })
})
