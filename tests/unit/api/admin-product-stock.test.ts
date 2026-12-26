/**
 * `PATCH /api/admin/products/:id/stock` — the انباردار endpoint.
 * Inventory write only; variant totals re-derive as the active sum.
 */
import { PATCH } from '@/app/api/admin/products/[productId]/stock/route'

import { ADMIN, json, prismaMock, silenceConsole } from './helpers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/cache', () => ({
   revalidateTag: vi.fn(),
   unstable_cache: (fn: unknown) => fn,
}))

const tx = {
   product: { update: vi.fn() },
   productVariant: { update: vi.fn(), findMany: vi.fn() },
   auditLog: { create: vi.fn() },
}

let actorRoles = ['warehouse']
let variants: { id: string; stock: number; isAvailable: boolean }[] = []

const call = (body: unknown) =>
   PATCH(json(body, ADMIN), { params: Promise.resolve({ productId: 'p1' }) })

beforeEach(() => {
   silenceConsole()
   vi.clearAllMocks()
   actorRoles = ['warehouse']
   variants = []
   prismaMock.$transaction.mockImplementation(
      (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)
   )
   prismaMock.user.findUnique.mockImplementation((args: unknown) => {
      const select = (args as { select?: Record<string, unknown> })?.select
      if (select && 'isActive' in select)
         return Promise.resolve({
            id: 'owner-1',
            isActive: true,
            isBanned: false,
            roles: actorRoles.map((roleId) => ({ roleId })),
         })
      return Promise.resolve(null)
   })
   prismaMock.product.findUnique.mockImplementation(() =>
      Promise.resolve({ id: 'p1', stock: 10, variants })
   )
   tx.product.update.mockResolvedValue({})
   tx.productVariant.update.mockResolvedValue({})
   tx.auditLog.create.mockResolvedValue({ id: 'log1' })
})

describe('PATCH stock', () => {
   it('lets a warehouse keeper set a plain product stock', async () => {
      const response = await call({ stock: 42 })
      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual(
         expect.objectContaining({ stock: 42 })
      )
      expect(tx.product.update).toHaveBeenCalledWith(
         expect.objectContaining({ data: { stock: 42 } })
      )
   })

   it('refuses a role without inventory write', async () => {
      actorRoles = ['support']
      const response = await call({ stock: 1 })
      expect(response.status).toBe(403)
      expect(tx.product.update).not.toHaveBeenCalled()
   })

   it('derives the total from active variants', async () => {
      variants = [
         { id: 'v1', stock: 3, isAvailable: true },
         { id: 'v2', stock: 4, isAvailable: false },
      ]
      tx.productVariant.findMany.mockResolvedValue([
         { stock: 7, isAvailable: true },
         { stock: 4, isAvailable: false },
      ])
      const response = await call({
         variantStocks: [{ variantId: 'v1', stock: 7 }],
      })
      expect(response.status).toBe(200)
      await expect(response.json()).resolves.toEqual(
         expect.objectContaining({ stock: 7 })
      )
   })

   it('refuses a flat stock for a variant product', async () => {
      variants = [{ id: 'v1', stock: 3, isAvailable: true }]
      const response = await call({ stock: 9 })
      expect(response.status).toBe(400)
   })
})
