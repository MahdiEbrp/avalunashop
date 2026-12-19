import { PATCH } from '@/app/api/admin/contact-inquiries/[id]/route'
import { GET } from '@/app/api/admin/contact-inquiries/route'

import { ADMIN, call, get, mockUserReads, prismaMock } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const path = 'http://localhost/api/admin/contact-inquiries/inquiry-1'
const change = (body: unknown, headers: Record<string, string> = ADMIN) =>
   new Request(path, {
      method: 'PATCH',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
   })
const context = call({ id: 'inquiry-1' })
const inquiry = {
   id: 'inquiry-1',
   status: 'IN_PROGRESS',
   name: 'مشتری',
   subject: 'پیام',
}

beforeEach(() => {
   mockUserReads(prismaMock, null)
   prismaMock.userRole.findMany.mockResolvedValue([{ roleId: 'owner' }])
   prismaMock.contactInquiry.findUnique.mockResolvedValue({ status: 'OPEN' })
   prismaMock.contactInquiry.update.mockResolvedValue(inquiry)
})

describe('admin contact inbox', () => {
   it('denies unauthenticated reads and paginates the inbox', async () => {
      const denied = await GET(get())
      expect(denied.status).toBe(403)
      prismaMock.contactInquiry.count.mockResolvedValue(60)
      prismaMock.contactInquiry.findMany.mockResolvedValue([inquiry])
      const result = await GET(
         get(ADMIN, 'http://localhost/api/admin/contact-inquiries?page=2')
      )
      expect(result.status).toBe(200)
      await expect(result.json()).resolves.toMatchObject({
         inquiries: [inquiry],
         total: 60,
         page: 2,
         pageSize: 25,
      })
      expect(prismaMock.contactInquiry.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ skip: 25, take: 25 })
      )
   })

   it('clamps invalid and out-of-range pages to the available inbox', async () => {
      prismaMock.contactInquiry.count.mockResolvedValue(1)
      const invalid = await GET(
         get(ADMIN, 'http://localhost/api/admin/contact-inquiries?page=none')
      )
      const invalidBody = await invalid.json()
      expect(invalidBody.page).toBe(1)
      const excessive = await GET(
         get(ADMIN, 'http://localhost/api/admin/contact-inquiries?page=999')
      )
      const excessiveBody = await excessive.json()
      expect(excessiveBody.page).toBe(1)
   })

   it('refuses unauthorized status changes and malformed status values', async () => {
      const denied = await PATCH(change({ status: 'CLOSED' }, {}), context)
      expect(denied.status).toBe(403)
      const invalid = await PATCH(change({ status: 'INVALID' }), context)
      expect(invalid.status).toBe(400)
      expect(prismaMock.contactInquiry.update).not.toHaveBeenCalled()
   })

   it('returns 404 for missing inquiries and audits actual transitions atomically', async () => {
      prismaMock.contactInquiry.findUnique.mockResolvedValueOnce(null)
      const missing = await PATCH(change({ status: 'CLOSED' }), context)
      expect(missing.status).toBe(404)
      const result = await PATCH(change({ status: 'IN_PROGRESS' }), context)
      expect(result.status).toBe(200)
      await expect(result.json()).resolves.toEqual({
         id: inquiry.id,
         status: inquiry.status,
      })
      expect(prismaMock.auditLog.create).toHaveBeenCalledWith(
         expect.objectContaining({
            data: expect.objectContaining({
               action: 'CONTACT_INQUIRY_STATUS_CHANGE',
            }),
         })
      )
   })

   it('does not audit an unchanged status and masks storage failures', async () => {
      prismaMock.contactInquiry.findUnique.mockResolvedValue({
         status: 'IN_PROGRESS',
      })
      const unchanged = await PATCH(change({ status: 'IN_PROGRESS' }), context)
      expect(unchanged.status).toBe(200)
      expect(prismaMock.auditLog.create).not.toHaveBeenCalled()
      prismaMock.contactInquiry.findUnique.mockRejectedValueOnce(
         new Error('offline')
      )
      const failed = await PATCH(change({ status: 'CLOSED' }), context)
      expect(failed.status).toBe(500)
   })
})
