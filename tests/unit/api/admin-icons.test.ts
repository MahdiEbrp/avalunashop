import { DELETE, GET, POST } from '@/app/api/admin/icons/route'
import { SvgSanitizeError } from '@/lib/svg-sanitize'

const gate = vi.hoisted(() => ({
   permission: vi.fn(),
   consume: vi.fn(),
   list: vi.fn(),
   create: vi.fn(),
   remove: vi.fn(),
}))
vi.mock('@/lib/require-permission', () => ({
   requirePermission: gate.permission,
   forbidden: () => new Response(null, { status: 403 }),
}))
vi.mock('@/lib/rate-limit', () => ({
   consume: gate.consume,
   limitKey: () => 'admin-icon-upload',
   clientIp: () => '127.0.0.1',
   ADMIN_WRITE_POLICY: {},
   tooManyRequests: () => new Response(null, { status: 429 }),
}))
vi.mock('@/lib/custom-icons', () => ({
   listCustomIcons: gate.list,
   createCustomIcon: gate.create,
   deleteCustomIcon: gate.remove,
}))

const post = (body: unknown) =>
   new Request('http://localhost/api/admin/icons', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
   })

const VALID_SVG = '<svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'

beforeEach(() => {
   vi.clearAllMocks()
   gate.permission.mockResolvedValue({ id: 'owner-1', roles: ['owner'] })
   gate.consume.mockResolvedValue({ allowed: true })
   gate.list.mockResolvedValue([{ id: 'clx123456789', name: 'logo' }])
   gate.create.mockResolvedValue({ id: 'clx123456789', name: 'logo' })
   gate.remove.mockResolvedValue(true)
})

const statusOf = async (response: Promise<Response>) => {
   const resolved = await response
   return resolved.status
}

describe('admin icons', () => {
   it('requires media permission for list, upload, and delete', async () => {
      gate.permission.mockResolvedValue(null)
      expect(
         await statusOf(GET(new Request('http://localhost/api/admin/icons')))
      ).toBe(403)
      expect(await statusOf(POST(post({ name: 'x', svg: VALID_SVG })))).toBe(
         403
      )
      expect(
         await statusOf(
            DELETE(
               new Request('http://localhost/api/admin/icons?id=clx123456789', {
                  method: 'DELETE',
               })
            )
         )
      ).toBe(403)
      expect(gate.create).not.toHaveBeenCalled()
   })

   it('uploads through the sanitizer-backed creator', async () => {
      const response = await POST(post({ name: 'logo', svg: VALID_SVG }))
      expect(response.status).toBe(201)
      expect(gate.create).toHaveBeenCalledWith({
         name: 'logo',
         svg: VALID_SVG,
         actorId: 'owner-1',
      })
   })

   it('maps sanitizer rejection to 422 and bad bodies to 400', async () => {
      gate.create.mockRejectedValueOnce(new SvgSanitizeError('NO_SHAPES'))
      const rejected = await POST(post({ name: 'x', svg: '<svg/>' }))
      expect(rejected.status).toBe(422)
      expect(await statusOf(POST(post({ name: 'x' })))).toBe(400)
      expect(await statusOf(POST(post({ name: 'x', svg: 42 })))).toBe(400)
   })

   it('rate-limits uploads', async () => {
      gate.consume.mockResolvedValueOnce({
         allowed: false,
         retryAfterSeconds: 5,
      })
      expect(await statusOf(POST(post({ name: 'x', svg: VALID_SVG })))).toBe(
         429
      )
      expect(gate.create).not.toHaveBeenCalled()
   })
})
