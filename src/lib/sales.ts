import prisma from '@/lib/prisma'

const CONTRACT_PRODUCTID = 'productId' as const

/**
 * Units sold per product across orders excluding unpaid, cancelled, denied or
 * refunding/refunded orders. Used by the Amazing Offers sell-through bar — a real number,
 * never an invented one.
 */

export const EXCLUDED_SOLD_STATUSES = [
   'PendingPayment',
   'Cancelled',
   'RefundProcessing',
   'RefundCompleted',
   'ReturnProcessing',
   'ReturnCompleted',
   'Denied',
] as const

export async function getSoldCounts(
   productIds: string[]
): Promise<Map<string, number>> {
   const ids = [...new Set(productIds.filter(Boolean))]
   if (ids.length === 0) return new Map()

   const grouped = await prisma.orderItem.groupBy({
      by: [CONTRACT_PRODUCTID],
      where: {
         productId: { in: ids },
         order: { status: { notIn: [...EXCLUDED_SOLD_STATUSES] } },
      },
      _sum: { count: true },
   })

   const counts = new Map<string, number>()
   for (const row of grouped) {
      counts.set(row.productId, row._sum.count ?? 0)
   }

   return counts
}
