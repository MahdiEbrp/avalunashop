import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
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
   const actor = await requirePermission(req, 'payment-providers', 'write')
   if (!actor) return forbidden()
   const parsed = schema.safeParse(await req.json().catch(() => null))
   if (!parsed.success)
      return NextResponse.json({ message: 'INVALID' }, { status: 400 })
   /* The toggle decides what checkout offers when no gateway is usable, so
      flipping it leaves the same trail a gateway edit does. The previous
      value is read inside the transaction (defaulting to enabled, as
      `readDefaultCodState` reads a missing row) and a no-op save writes no
      audit row. */
   await prisma.$transaction(async (tx) => {
      const current = await tx.storeSetting.findUnique({
         where: { id: 'default' },
         select: { defaultCodPaymentEnabled: true },
      })
      const changes = diffFields(
         {
            defaultCodPaymentEnabled: current?.defaultCodPaymentEnabled ?? true,
         },
         { defaultCodPaymentEnabled: parsed.data.enabled }
      )

      await tx.storeSetting.upsert({
         where: { id: 'default' },
         create: {
            id: 'default',
            defaultCodPaymentEnabled: parsed.data.enabled,
         },
         update: { defaultCodPaymentEnabled: parsed.data.enabled },
      })

      if (changes) {
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: 'PAYMENT_PROVIDER_UPDATE',
            entityType: 'PaymentProvider',
            entityId: 'default',
            changes,
            metadata: { default: true },
         })
      }
   })
   return NextResponse.json(await state(), {
      headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
   })
}
