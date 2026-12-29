import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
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
   const actor = await requirePermission(req, 'shipping-methods', 'write')
   if (!actor) return forbidden()
   const parsed = schema.safeParse(await req.json().catch(() => null))
   if (!parsed.success)
      return NextResponse.json({ message: 'INVALID' }, { status: 400 })
   /* Toggling the postpaid fallback decides whether checkout can offer
      delivery at all when no method is active, so it leaves the same trail
      as a shipping-method edit — in the same transaction as the upsert. A
      toggle to the value already in effect (the column defaults to true
      before the singleton row exists) is a no-op and writes nothing. */
   await prisma.$transaction(async (tx) => {
      const store = await tx.storeSetting.findUnique({
         where: { id: 'default' },
         select: { defaultPostpaidShippingEnabled: true },
      })
      const changes = diffFields(
         {
            defaultPostpaidShippingEnabled:
               store?.defaultPostpaidShippingEnabled ?? true,
         },
         { defaultPostpaidShippingEnabled: parsed.data.enabled }
      )
      await tx.storeSetting.upsert({
         where: { id: 'default' },
         create: {
            id: 'default',
            defaultPostpaidShippingEnabled: parsed.data.enabled,
         },
         update: { defaultPostpaidShippingEnabled: parsed.data.enabled },
      })
      if (changes) {
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: 'SHIPPING_METHOD_UPDATE',
            entityType: 'ShippingMethod',
            entityId: 'default',
            changes,
            metadata: {
               setting: 'defaultPostpaidShippingEnabled',
               enabled: parsed.data.enabled,
            },
         })
      }
   })
   return NextResponse.json(await state(), {
      headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
   })
}
