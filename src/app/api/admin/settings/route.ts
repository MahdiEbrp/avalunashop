import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor, forbidden } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const CONTRACT_IRT = 'IRT' as const
const MAX_AUTH_BLOCKED_MESSAGE_500 = 500
const DEFAULT_VARIANT = 'default' as const
const CODE_ADMIN_SETTINGS_GET = '[ADMIN_SETTINGS_GET]' as const
const CODE_SETTINGS_READ_FAILED = 'SETTINGS_READ_FAILED' as const
const CODE_INVALID_SETTINGS = 'INVALID_SETTINGS' as const
const CODE_ADMIN_SETTINGS_PUT = '[ADMIN_SETTINGS_PUT]' as const
const CODE_SETTINGS_SAVE_FAILED = 'SETTINGS_SAVE_FAILED' as const
const SETTING_UPDATE = 'SETTING_UPDATE' as const
const APP_SETTING = 'AppSetting' as const
const SETTINGS_SECTION = 'settings' as const

/* Tax lives in `/admin/tax` and the gateway in `/admin/gateways`. What is
   left here is the store-level identity: the currency every amount is
   written in. Keeping one field in one place is the whole point of the
   split — a second editor for `taxRate` was how the two drifted. */
const updateSchema = z.object({
   currency: z.literal(CONTRACT_IRT).optional(),
   loginEnabled: z.boolean().optional(),
   signupEnabled: z.boolean().optional(),
   emailLoginEnabled: z.boolean().optional(),
   phoneLoginEnabled: z.boolean().optional(),
   usernameLoginEnabled: z.boolean().optional(),
   authBlockedMessage: z
      .string()
      .trim()
      .min(1)
      .max(MAX_AUTH_BLOCKED_MESSAGE_500)
      .optional(),
})

/**
 * Owner only.
 *
 * `settings` is the section `adminGrants()` withholds: mail transport and
 * payment credentials are where a quiet mistake costs the most. A plain
 * `'settings', 'write'` check would pass for any administrator, so the roles
 * are examined against the matrix instead.
 */
async function adminRequestActor(req: Request) {
   const actor = await adminActor(req)
   return actor !== null && isPrimaryAdministrator(actor.roles) ? actor : null
}

export async function GET(req: Request) {
   if (!(await adminRequestActor(req))) {
      return forbidden()
   }

   try {
      const [store, money, providerCount] = await Promise.all([
         prisma.storeSetting.upsert({
            where: { id: DEFAULT_VARIANT },
            create: { id: DEFAULT_VARIANT },
            update: {},
         }),
         prisma.$transaction([
            prisma.taxRate.count({ where: { isActive: true } }),
            prisma.paymentProvider.count({ where: { isActive: true } }),
         ]),
         prisma.paymentProvider.count(),
      ])

      return NextResponse.json({
         currency: store.currency,
         loginEnabled: store.loginEnabled,
         signupEnabled: store.signupEnabled,
         emailLoginEnabled: store.emailLoginEnabled,
         phoneLoginEnabled: store.phoneLoginEnabled,
         usernameLoginEnabled: store.usernameLoginEnabled,
         authBlockedMessage: store.authBlockedMessage,
         /* The two summary counts let this page point at the new screens with
            a real number instead of an empty link. */
         activeTaxRates: money[0],
         activeGateways: money[1],
         gatewayCount: providerCount,
      })
   } catch (error) {
      console.error(CODE_ADMIN_SETTINGS_GET, error)
      return NextResponse.json(
         { message: CODE_SETTINGS_READ_FAILED },
         { status: 500 }
      )
   }
}

async function PUTImpl(req: Request) {
   const actor = await adminRequestActor(req)
   if (!actor) {
      return forbidden()
   }

   try {
      const input = updateSchema.parse(await req.json())

      /* Mutation and audit row commit together, and the previous row is read
         inside the same transaction so the diff cannot describe a state a
         concurrent save already replaced. Only the fields the caller sent
         are diffed: defaults the upsert materialises on create are not a
         change anyone made. A save that changes nothing writes no row. */
      await prisma.$transaction(async (tx) => {
         const previous = await tx.storeSetting.findUnique({
            where: { id: DEFAULT_VARIANT },
            select: {
               currency: true,
               loginEnabled: true,
               signupEnabled: true,
               emailLoginEnabled: true,
               phoneLoginEnabled: true,
               usernameLoginEnabled: true,
               authBlockedMessage: true,
            },
         })
         await tx.storeSetting.upsert({
            where: { id: DEFAULT_VARIANT },
            create: { id: DEFAULT_VARIANT, ...input },
            update: input,
         })
         const previousRow = (previous ?? {}) as Record<string, unknown>
         const before: Record<string, unknown> = {}
         for (const key of Object.keys(input))
            before[key] = previousRow[key] ?? null
         const changes = diffFields(before, { ...input })
         if (changes)
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: SETTING_UPDATE,
               entityType: APP_SETTING,
               entityId: DEFAULT_VARIANT,
               changes,
               metadata: { section: SETTINGS_SECTION },
            })
      })

      return NextResponse.json({ saved: true })
   } catch (error) {
      /* A malformed body is a client error, not a server fault. */
      if (error instanceof SyntaxError) {
         return NextResponse.json(
            { message: CODE_INVALID_SETTINGS },
            { status: 400 }
         )
      }
      if (error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_SETTINGS, issues: error.issues },
            { status: 400 }
         )
      }
      console.error(CODE_ADMIN_SETTINGS_PUT, error)
      return NextResponse.json(
         { message: CODE_SETTINGS_SAVE_FAILED },
         { status: 500 }
      )
   }
}

export const PUT = withBrowserMutationReceipt(PUTImpl)
