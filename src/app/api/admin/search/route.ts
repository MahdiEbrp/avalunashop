import { hasPermission } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { adminActor, forbidden } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { normalizeSearchInput, searchVariants } from '@/lib/search'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

const TAKE = 6

/**
 * Backs the Ctrl-K palette, whose placeholder promises product and order
 * search. Each record type is gated on its own section permission, so a
 * catalogue-only account never sees orders (and vice versa). Persian
 * spelling variants (Arabic ي/ك, ZWNJ, Persian digits) are expanded the
 * same way storefront search does it.
 */
export async function GET(request: Request) {
   const actor = await adminActor(request)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-global-search', clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const query = normalizeSearchInput(
      new URL(request.url).searchParams.get('q') ?? ''
   ).slice(0, 80)
   if (query.length < 2) {
      return NextResponse.json(
         { products: [], orders: [] },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }

   const variants = searchVariants(query)
   const containsAny = (field: string) =>
      variants.map((variant) => ({
         [field]: { contains: variant, mode: 'insensitive' as const },
      }))

   const canProducts = hasPermission(actor.roles, 'products', 'read')
   const canOrders = hasPermission(actor.roles, 'orders', 'read')
   const numeric = query.replace(/^#/, '')
   const orderNumber = /^\d{1,12}$/.test(numeric) ? Number(numeric) : null

   const [products, orders] = await Promise.all([
      canProducts
         ? prisma.product.findMany({
              where: {
                 OR: [...containsAny('title'), ...containsAny('slug')],
              },
              select: { id: true, title: true, status: true },
              orderBy: { updatedAt: 'desc' },
              take: TAKE,
           })
         : Promise.resolve([]),
      canOrders
         ? prisma.order.findMany({
              where: {
                 OR: [
                    ...(orderNumber === null ? [] : [{ number: orderNumber }]),
                    ...variants.map((variant) => ({
                       user: {
                          OR: [
                             {
                                name: {
                                   contains: variant,
                                   mode: 'insensitive' as const,
                                },
                             },
                             { phone: { contains: variant } },
                          ],
                       },
                    })),
                 ],
              },
              select: {
                 id: true,
                 number: true,
                 status: true,
                 user: { select: { name: true, phone: true } },
              },
              orderBy: { createdAt: 'desc' },
              take: TAKE,
           })
         : Promise.resolve([]),
   ])

   return NextResponse.json(
      {
         products: products.map((product) => ({
            id: product.id,
            label: product.title,
            href: `/admin/products/${product.id}`,
         })),
         orders: orders.map((order) => {
            const customer = order.user.name ? ` — ${order.user.name}` : ''
            return {
               id: order.id,
               label: `#${order.number}${customer}`,
               href: `/admin/orders/${order.id}`,
            }
         }),
      },
      { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
   )
}
