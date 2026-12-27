import { recordOrderEvent } from '@/lib/order-events'

function fakeTx(staff: { id: string; roles: string[] }[]) {
   const events: Record<string, unknown>[] = []
   const notifications: Record<string, unknown>[] = []
   const tx = {
      orderEvent: {
         findUnique: vi.fn(({ where }: never) => {
            const key = (where as { dedupeKey: string }).dedupeKey
            return events.find((e) => e.dedupeKey === key) ?? null
         }),
         create: vi.fn(({ data }: never) => {
            const event = { id: `ev-${events.length + 1}`, ...(data as object) }
            events.push(event)
            return event
         }),
      },
      user: {
         findMany: vi.fn(() =>
            staff.map((s) => ({
               id: s.id,
               roles: s.roles.map((roleId) => ({ roleId })),
            }))
         ),
      },
      notification: {
         createMany: vi.fn(({ data }: never) => {
            let count = 0
            for (const row of data as Record<string, unknown>[]) {
               if (notifications.some((n) => n.dedupeKey === row.dedupeKey))
                  continue
               notifications.push(row)
               count += 1
            }
            return { count }
         }),
      },
   }
   return { tx: tx as never, events, notifications }
}

const STAFF = [
   { id: 'owner-1', roles: ['owner'] },
   { id: 'seller-1', roles: ['seller'] },
   { id: 'sales-1', roles: ['sales'] },
   { id: 'support-1', roles: ['support'] },
   { id: 'catalog-1', roles: ['catalog'] },
]

describe('recordOrderEvent fanout', () => {
   it('notifies customer + orders staff, never catalogue-only staff', async () => {
      const { tx, notifications } = fakeTx(STAFF)
      const result = await recordOrderEvent(tx, {
         orderId: 'o1',
         orderNumber: 7,
         customerId: 'cust-1',
         type: 'created',
         actorId: 'cust-1',
         dedupeKey: 'created:o1',
      })
      expect(result.created).toBe(true)
      const ids = notifications
         .map((n) => n.userId as string)
         .toSorted((a, b) => a.localeCompare(b))
      expect(ids).toEqual([
         'cust-1',
         'owner-1',
         'sales-1',
         'seller-1',
         'support-1',
      ])
      const customer = notifications.find((n) => n.userId === 'cust-1')
      expect(customer?.href).toBe('/profile/orders/o1')
      const seller = notifications.find((n) => n.userId === 'seller-1')
      expect(seller?.href).toBe('/admin/orders/o1')
      expect(seller?.title).toContain('سفارش 7')
   })

   it('does not notify a staff actor about their own action', async () => {
      const { tx, notifications } = fakeTx(STAFF)
      await recordOrderEvent(tx, {
         orderId: 'o1',
         orderNumber: 7,
         customerId: 'cust-1',
         type: 'shipped',
         actorId: 'seller-1',
         note: 'کد رهگیری: 123',
         dedupeKey: 'status:o1:Processing->Shipped',
      })
      const ids = notifications.map((n) => n.userId)
      expect(ids).not.toContain('seller-1')
      expect(ids).toContain('cust-1')
      expect(ids).toContain('owner-1')
   })

   it('replay with same dedupeKey logs and notifies once', async () => {
      const { tx, events, notifications } = fakeTx(STAFF)
      const input = {
         orderId: 'o1',
         orderNumber: 7,
         customerId: 'cust-1',
         type: 'payment_paid' as const,
         dedupeKey: 'paid:p1',
      }
      await recordOrderEvent(tx, input)
      const second = await recordOrderEvent(tx, input)
      expect(second.created).toBe(false)
      expect(events).toHaveLength(1)
      expect(notifications).toHaveLength(5)
   })
})
