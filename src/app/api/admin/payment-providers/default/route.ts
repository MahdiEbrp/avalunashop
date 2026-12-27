import { readDefaultCodState } from '@/lib/payments/default-cod'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const schema = z.object({ enabled: z.boolean() })

async function state() {
   const { enabled, activeGatewayCount, inEffect } =
      await readDefaultCodState(prisma)
   return { enabled, activeGatewayCount, inEffect }
}

export async function GET(req: Request) {
   if (!(await requirePermission(req, 'payment-providers', 'read')))
      return forbidden()
   return NextResponse.json(await state(), {
      headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
   })
}

export async function PATCH(req: Request) {
   if (!(await requirePermission(req, 'payment-providers', 'write')))
      return forbidden()
   const parsed = schema.safeParse(await req.json().catch(() => null))
   if (!parsed.success)
      return NextResponse.json({ message: 'INVALID' }, { status: 400 })
   await prisma.storeSetting.upsert({
      where: { id: 'default' },
      create: {
         id: 'default',
         defaultCodPaymentEnabled: parsed.data.enabled,
      },
      update: { defaultCodPaymentEnabled: parsed.data.enabled },
   })
   return NextResponse.json(await state(), {
      headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
   })
}
