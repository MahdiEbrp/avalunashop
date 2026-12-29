import { createExportRoute } from '@/lib/admin/export'
import JSZip from 'jszip'

const mocks = vi.hoisted(() => ({
   permission: vi.fn(),
   consume: vi.fn(),
   audit: vi.fn(),
   transaction: vi.fn(),
}))
vi.mock('@/lib/require-permission', () => ({
   requirePermission: mocks.permission,
   forbidden: () => new Response(null, { status: 403 }),
}))
vi.mock('@/lib/rate-limit', () => ({
   consumeAll: mocks.consume,
   limitKey: () => 'quota',
   clientIp: () => '127.0.0.1',
   ADMIN_WRITE_POLICY: { limit: 1 },
   tooManyRequests: () => new Response(null, { status: 429 }),
}))
vi.mock('@/lib/prisma', () => ({
   default: { $transaction: mocks.transaction },
}))
vi.mock('@/lib/audit', () => ({ recordAudit: mocks.audit }))

const config = {
   section: 'orders' as const,
   rateKey: 'orders-export',
   filenameBase: 'orders',
   sheetName: 'سفارش‌ها',
   maxRows: 2,
   sensitive: true,
   parse: (params: Record<string, string>) => ({ q: params.q }),
   count: vi.fn().mockResolvedValue(3),
   fetch: vi.fn().mockResolvedValue([
      { name: '=1+1', count: 2 },
      { name: 'كتاب', count: 5 },
   ]),
   columns: [
      {
         header: 'نام',
         value: (row: { name: string }) => row.name,
         kind: 'text' as const,
      },
      {
         header: 'تعداد',
         value: (row: { count: number }) => row.count,
         kind: 'number' as const,
      },
   ],
}
const handler = createExportRoute<
   { q: string },
   { name: string; count: number }
>(config)
const request = (query = '') =>
   new Request(`http://localhost/api/admin/orders/export${query}`)

beforeEach(() => {
   vi.clearAllMocks()
   mocks.permission.mockResolvedValue({ id: 'owner-1', roles: ['owner'] })
   mocks.consume.mockResolvedValue({ allowed: true })
   mocks.transaction.mockImplementation(
      async (callback: (tx: object) => Promise<void>) => callback({})
   )
   config.count.mockResolvedValue(3)
   config.fetch.mockResolvedValue([
      { name: '=1+1', count: 2 },
      { name: 'كتاب', count: 5 },
   ])
})

describe('shared admin export handler', () => {
   it('requires read permission and rejects unsupported formats and quotas', async () => {
      mocks.permission.mockResolvedValueOnce(null)
      const denied = await handler(request())
      expect(denied.status).toBe(403)
      expect(config.fetch).not.toHaveBeenCalled()

      const invalid = await handler(request('?format=bad'))
      expect(invalid.status).toBe(400)
      expect(config.fetch).not.toHaveBeenCalled()

      mocks.consume.mockResolvedValueOnce({
         allowed: false,
         retryAfterSeconds: 30,
      })
      const limited = await handler(request())
      expect(limited.status).toBe(429)
      expect(config.fetch).not.toHaveBeenCalled()
   })

   it('exports all filtered results up to the limit, audits sensitive access and signals truncation', async () => {
      const response = await handler(
         request('?q=hello&format=csv-semicolon&page=2')
      )
      expect(response.status).toBe(200)
      /* The actor rides along so a section can scope rows to its owner. */
      const actor = { id: 'owner-1', roles: ['owner'] }
      expect(config.count).toHaveBeenCalledWith({ q: 'hello' }, actor)
      expect(config.fetch).toHaveBeenCalledWith({ q: 'hello' }, 2, actor)
      expect(response.headers.get('X-Export-Truncated')).toBe('1')
      expect(response.headers.get('X-Total-Count')).toBe('3')
      expect(response.headers.get('X-Exported-Count')).toBe('2')
      expect(response.headers.get('Cache-Control')).toBe('no-store')
      expect(await response.text()).toBe("نام;تعداد\r\n'=1+1;2\r\nکتاب;5")
      expect(mocks.audit).toHaveBeenCalledWith(
         expect.anything(),
         expect.objectContaining({
            actorId: 'owner-1',
            entityId: 'orders',
            action: 'EXPORT',
         })
      )
   })

   it('writes a right-to-left XLSX with text formulas and numeric cells', async () => {
      config.count.mockResolvedValueOnce(2)
      const response = await handler(request('?format=xlsx'))
      expect(response.status).toBe(200)
      expect(response.headers.get('Content-Type')).toContain(
         'spreadsheetml.sheet'
      )
      expect(response.headers.get('X-Export-Truncated')).toBeNull()
      const zip = await JSZip.loadAsync(await response.arrayBuffer())
      const sheet = await zip.file('xl/worksheets/sheet1.xml')?.async('text')
      expect(sheet).toContain('rightToLeft="1"')
      expect(sheet).toContain('state="frozen"')
      expect(sheet).toContain('<t xml:space="preserve">نام</t>')
      // User data must be literal text, never a formula node.
      expect(sheet).toContain(
         '<c r="A2" s="1" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>'
      )
      expect(sheet).toContain('<c r="B2" s="0" t="n"><v>2</v></c>')
      expect(sheet).not.toContain('<f>')
   })

   it('does not return a file if the audit fails', async () => {
      mocks.audit.mockRejectedValueOnce(new Error('audit down'))
      const failure = await handler(request())
      expect(failure.status).toBe(500)
   })
})
