import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import {
   ORDERS_PAGE_SIZE,
   buildOrderWhere,
   getOrderBy,
   parseOrdersQuery,
} from '@/lib/admin/orders'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'

const CONTRACT_ORDERS = 'orders' as const
const READ_ACCESS = 'read' as const
const USERID_HEADER = 'userId' as const
const Q_HEADER = 'q' as const
const NUMBER_TYPE = 'number' as const
const ISPAID_HEADER = 'isPaid' as const
const BRAND_HEADER = 'brand' as const
const CATEGORY_HEADER = 'category' as const
const MINPAYABLE_HEADER = 'minPayable' as const
const MAXPAYABLE_HEADER = 'maxPayable' as const
const FROM_HEADER = 'from' as const
const TO_HEADER = 'to' as const
const SORT_HEADER = 'sort' as const
const CURRENT_PAGE_ARIA = 'page' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_ADMIN_ORDERS_GET = '[ADMIN_ORDERS_GET]' as const
const CODE_ORDERS_READ_FAILED = 'ORDERS_READ_FAILED' as const

/**
 * JSON twin of the /admin/orders RSC page — same query contract, same Prisma
 * where/orderBy (see `src/lib/admin/orders.ts`). The page talks to the
 * database directly; this route exists for XHR/fetch clients (e.g. an admin
 * SPA or an export tool) that need the identical filter set.
 */
export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_ORDERS, READ_ACCESS)))
      return forbidden()

   try {
      const { searchParams } = new URL(req.url)
      const query = parseOrdersQuery({
         userId: searchParams.get(USERID_HEADER) ?? undefined,
         q: searchParams.get(Q_HEADER) ?? undefined,
         number: searchParams.get(NUMBER_TYPE) ?? undefined,
         isPaid: searchParams.get(ISPAID_HEADER) ?? undefined,
         brand: searchParams.get(BRAND_HEADER) ?? undefined,
         category: searchParams.get(CATEGORY_HEADER) ?? undefined,
         minPayable: searchParams.get(MINPAYABLE_HEADER) ?? undefined,
         maxPayable: searchParams.get(MAXPAYABLE_HEADER) ?? undefined,
         from: searchParams.get(FROM_HEADER) ?? undefined,
         to: searchParams.get(TO_HEADER) ?? undefined,
         sort: searchParams.get(SORT_HEADER) ?? undefined,
         page: searchParams.get(CURRENT_PAGE_ARIA) ?? undefined,
      })
      const where = buildOrderWhere(query)

      const total = await prisma.order.count({ where })
      const page = clampPage(query.page, total, ORDERS_PAGE_SIZE)
      const orders = await prisma.order.findMany({
         where,
         select: {
            id: true,
            number: true,
            payable: true,
            isPaid: true,
            status: true,
            createdAt: true,
            user: {
               select: { id: true, name: true, phone: true, email: true },
            },
         },
         orderBy: getOrderBy(query.sort),
         skip: (page - 1) * ORDERS_PAGE_SIZE,
         take: ORDERS_PAGE_SIZE,
      })

      return NextResponse.json(
         {
            orders,
            total,
            page,
            totalPages: totalPagesFor(total, ORDERS_PAGE_SIZE),
         },
         { headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER } }
      )
   } catch (error) {
      console.error(CODE_ADMIN_ORDERS_GET, error)

      return NextResponse.json(
         { message: CODE_ORDERS_READ_FAILED },
         { status: 500 }
      )
   }
}
