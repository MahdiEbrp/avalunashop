import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const schema = z.object({ enabled: z.boolean() })

async function state() {
   const [store, activeMethodCount] = await Promise.all([
      prisma.storeSetting.findUnique({
         where: { id: 'default' },
         select: { defaultPostpaidShippingEnabled: true },
      }),
      prisma.shippingMethod.count({ where: { isActive: true } }),
   ])
   const enabled = store?.defaultPostpaidShippingEnabled ?? true
   return {
      enabled,
      activeMethodCount,
      inEffect: enabled && activeMethodCount === 0,
   }
}

export async function GET(req: Request) {
   if (!(await requirePermission(req, 'shipping-methods', 'read')))
      return forbidden()
   return NextResponse.json(await state(), {
      headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
   })
}

export async function PATCH(req: Request) {
   if (!(await requirePermission(req, 'shipping-methods', 'write')))
      return forbidden()
   const parsed = schema.safeParse(await req.json().catch(() => null))
   if (!parsed.success)
      return NextResponse.json({ message: 'INVALID' }, { status: 400 })
   await prisma.storeSetting.upsert({
      where: { id: 'default' },
      create: {
         id: 'default',
         defaultPostpaidShippingEnabled: parsed.data.enabled,
      },
      update: { defaultPostpaidShippingEnabled: parsed.data.enabled },
   })
   return NextResponse.json(await state(), {
      headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
   })
}
