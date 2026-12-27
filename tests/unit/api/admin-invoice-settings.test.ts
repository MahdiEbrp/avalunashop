/**
 * The seller legal identity behind «فاکتور فروش»: owner-only read/write,
 * stored as one AppSetting JSON row, with the store name as the fallback
 * identity until the form is filled in.
 */
import { GET, PUT } from '@/app/api/admin/settings/invoice/route'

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

const SELLER = {
   name: 'شرکت آزمایشی',
   economicCode: '411111111111',
   nationalId: '10100000000',
   registrationNumber: '12345',
   address: 'رشت، خیابان آزمایشی',
   postalCode: '1234567890',
   phone: '01312345678',
}

const put = (body: unknown, headers = ADMIN) =>
   new Request('http://localhost/api/admin/settings/invoice', {
      method: 'PUT',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
   })

beforeEach(() => {
   silenceConsole()
   mockUserReads(prismaMock, null)
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.appSetting.upsert.mockResolvedValue({ id: 'row-1' })
})

describe('/api/admin/settings/invoice', () => {
   it('refuses a non-owner on read and write', async () => {
      const read = await GET(get(USER))
      expect(read.status).toBe(403)
      const write = await PUT(put(SELLER, USER))
      expect(write.status).toBe(403)
      expect(prismaMock.appSetting.upsert).not.toHaveBeenCalled()
   })

   it('falls back to the store name before the form is filled in', async () => {
      const response = await GET(get(ADMIN))
      expect(response.status).toBe(200)
      const body = (await bodyOf(response)) as {
         seller: typeof SELLER
      }
      /* `store-name` has a declared default in app-secrets. */
      expect(body.seller.name).not.toBe('')
      expect(body.seller.economicCode).toBe('')
   })

   it('returns the stored seller', async () => {
      prismaMock.appSetting.findUnique.mockImplementation((args: unknown) =>
         Promise.resolve(
            (args as { where: { key: string } }).where.key ===
               'invoice-seller-info'
               ? {
                    value: JSON.stringify(SELLER),
                    kind: 'Setting',
                    isActive: true,
                 }
               : null
         )
      )
      const response = await GET(get(ADMIN))
      const body = (await bodyOf(response)) as { seller: typeof SELLER }
      expect(body.seller).toEqual(SELLER)
   })

   it('saves the seller as one system AppSetting row', async () => {
      const response = await PUT(put(SELLER))
      expect(response.status).toBe(200)
      expect(prismaMock.appSetting.upsert).toHaveBeenCalledWith(
         expect.objectContaining({
            where: { key: 'invoice-seller-info' },
            create: expect.objectContaining({
               key: 'invoice-seller-info',
               value: JSON.stringify(SELLER),
               kind: 'Setting',
               isSystem: true,
               updatedBy: 'owner-1',
            }),
         })
      )
   })

   it('rejects a malformed legal identity without writing', async () => {
      const response = await PUT(put({ ...SELLER, postalCode: '123' }))
      expect(response.status).toBe(400)
      expect(prismaMock.appSetting.upsert).not.toHaveBeenCalled()
   })
})
