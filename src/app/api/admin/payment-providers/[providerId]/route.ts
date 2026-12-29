import {
   PENDING_PAYMENT_WINDOW_MS,
   PROVIDER_SELECT,
   PendingPaymentsError,
   type ProviderRow,
   credentialRejection,
   credentialsReadable,
   sealMerchantKey,
   serializeProvider,
   withSandbox,
} from '@/lib/admin/payment-providers'
import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { paymentProviderConfigError } from '@/lib/providers/payment'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_80 = 80
const MAX_DESCRIPTION_500 = 500
const MAX_WEBSITE_URL_300 = 300
const CODE_EMPTY_PATCH = 'EMPTY_PATCH' as const
const CONTRACT_PAYMENT_PROVIDERS = 'payment-providers' as const
const WRITE_ACCESS = 'write' as const
const CODE_PAYMENT_PROVIDER_NOT_FOUND = 'PAYMENT_PROVIDER_NOT_FOUND' as const
const CONTRACT_LIVE = 'Live' as const
const CONTRACT_PROCESSING = 'Processing' as const
const CODE_GATEWAY_HAS_PENDING_TRANSACTIONS =
   'GATEWAY_HAS_PENDING_TRANSACTIONS' as const
const CODE_INVALID_PAYMENT_PROVIDER = 'INVALID_PAYMENT_PROVIDER' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_PAYMENT_PROVIDER_TITLE_EXISTS =
   'PAYMENT_PROVIDER_TITLE_EXISTS' as const
const CODE_ADMIN_PAYMENT_PROVIDER_PATCH =
   '[ADMIN_PAYMENT_PROVIDER_PATCH]' as const
const CODE_PAYMENT_PROVIDER_SAVE_FAILED =
   'PAYMENT_PROVIDER_SAVE_FAILED' as const
const CODE_ADMIN_PAYMENT_PROVIDER_DELETE =
   '[ADMIN_PAYMENT_PROVIDER_DELETE]' as const
const CODE_PAYMENT_PROVIDER_DELETE_FAILED =
   'PAYMENT_PROVIDER_DELETE_FAILED' as const
const ACTION_PAYMENT_PROVIDER_UPDATE = 'PAYMENT_PROVIDER_UPDATE' as const
const ACTION_PAYMENT_PROVIDER_DELETE = 'PAYMENT_PROVIDER_DELETE' as const
const ENTITY_PAYMENT_PROVIDER = 'PaymentProvider' as const

const patchSchema = z
   .object({
      title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_80).optional(),
      description: z
         .string()
         .trim()
         .max(MAX_DESCRIPTION_500)
         .nullable()
         .optional(),
      websiteUrl: z.url().max(MAX_WEBSITE_URL_300).nullable().optional(),
      isActive: z.boolean().optional(),
      sandbox: z.boolean().optional(),
      merchantKey: z.string().trim().max(MAX_DESCRIPTION_500).optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: CODE_EMPTY_PATCH,
   })

interface Context {
   params: Promise<{ providerId: string }>
}

/**
 * The provider fields the audit trail compares, projected off a
 * `PROVIDER_SELECT` row.
 *
 * `merchantKey` carries the sealed blob purely so `diffFields` can tell a
 * rotated key from an untouched one; `recordAudit` redacts the value by field
 * name, so the trail shows that the key changed and never what it changed to.
 * `sandbox` is read through the serializer because it lives inside the
 * free-form `settings` JSON, whose other keys are not this route's to diff.
 */
function auditableProvider(row: ProviderRow) {
   return {
      title: row.title,
      description: row.description,
      websiteUrl: row.websiteUrl,
      isActive: row.isActive,
      sandbox: serializeProvider(row).sandbox,
      merchantKey: row.credentialsEncrypted,
   }
}

/**
 * Why this row may not be switched on, or `null` to proceed.
 *
 * Activating is the moment a stored row starts settling checkouts, so it
 * re-checks what create enforces: a fake row — however its mode column
 * reads — must not switch on in production, and a code/mode mismatch must
 * not switch on anywhere. Renaming or disabling such a row stays allowed;
 * only arming it is refused. A live gateway also needs a key the server
 * can actually decrypt; a fake has no key by design, so it is exempt — the
 * same rule `POST` applies, for the same reason.
 */
function activationRefusal(
   existing: { code: string | null; mode: string },
   nextActive: boolean,
   credentialsEncrypted: string | null
): Response | null {
   if (!nextActive) return null

   if (
      existing.code &&
      paymentProviderConfigError(
         existing.code,
         existing.mode as 'Live' | 'Fake'
      )
   ) {
      return NextResponse.json(
         { message: CODE_INVALID_PAYMENT_PROVIDER },
         { status: 400 }
      )
   }

   if (
      existing.mode === CONTRACT_LIVE &&
      !credentialsReadable(credentialsEncrypted)
   ) {
      return credentialRejection()
   }

   return null
}

async function PATCHImpl(req: Request, { params }: Context) {
   const actor = await requirePermission(
      req,
      CONTRACT_PAYMENT_PROVIDERS,
      WRITE_ACCESS
   )
   if (!actor) return forbidden()
   const { providerId } = await params

   try {
      const input = patchSchema.parse(await req.json())

      const existing = await prisma.paymentProvider.findUnique({
         where: { id: providerId },
         select: PROVIDER_SELECT,
      })
      if (!existing)
         return NextResponse.json(
            { message: CODE_PAYMENT_PROVIDER_NOT_FOUND },
            { status: 404 }
         )

      const credentialsEncrypted = sealMerchantKey(
         input.merchantKey,
         existing.credentialsEncrypted
      )
      if (input.merchantKey && credentialsEncrypted === null) {
         return credentialRejection()
      }

      const nextActive = input.isActive ?? existing.isActive
      const refusal = activationRefusal(
         existing,
         nextActive,
         credentialsEncrypted
      )
      if (refusal) return refusal

      /* Only a change that can break in-flight checkouts needs the guard: a
         rename or a description edit is harmless while a payment is open. */
      const gatewayChanged =
         Boolean(input.merchantKey) ||
         (input.sandbox !== undefined &&
            input.sandbox !== serializeProvider(existing).sandbox) ||
         nextActive !== existing.isActive

      const provider = await prisma.$transaction(async (tx) => {
         if (gatewayChanged) {
            const pending = await tx.payment.count({
               where: {
                  providerId: existing.id,
                  status: CONTRACT_PROCESSING,
                  createdAt: {
                     gte: new Date(Date.now() - PENDING_PAYMENT_WINDOW_MS),
                  },
               },
            })
            if (pending > 0) throw new PendingPaymentsError()
         }

         const data = {
            ...(input.title === undefined ? {} : { title: input.title }),
            ...(input.description === undefined
               ? {}
               : { description: input.description }),
            ...(input.websiteUrl === undefined
               ? {}
               : { websiteUrl: input.websiteUrl }),
            ...(input.isActive === undefined
               ? {}
               : { isActive: input.isActive }),
            ...(input.sandbox === undefined
               ? {}
               : { settings: withSandbox(existing.settings, input.sandbox) }),
            credentialsEncrypted,
            ...(input.merchantKey ? { credentialsUpdatedAt: new Date() } : {}),
         }

         const updated = await tx.paymentProvider.update({
            where: { id: providerId },
            data,
            select: {
               ...PROVIDER_SELECT,
               _count: { select: { orders: true } },
            },
         })

         /* Only the fields that actually moved; a save that changes nothing
            writes no trail row, so the log stays a record of edits rather
            than of button presses. */
         const changes = diffFields(
            auditableProvider(existing),
            auditableProvider(updated)
         )
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_PAYMENT_PROVIDER_UPDATE,
               entityType: ENTITY_PAYMENT_PROVIDER,
               entityId: providerId,
               changes,
            })
         }

         return updated
      })

      return NextResponse.json(serializeProvider(provider))
   } catch (error) {
      if (error instanceof PendingPaymentsError) {
         return NextResponse.json(
            { message: CODE_GATEWAY_HAS_PENDING_TRANSACTIONS },
            { status: 409 }
         )
      }
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_PAYMENT_PROVIDER },
            { status: 400 }
         )
      }
      if (
         error &&
         typeof error === 'object' &&
         CONTRACT_CODE in error &&
         error.code === CONTRACT_P2002
      ) {
         return NextResponse.json(
            { message: CODE_PAYMENT_PROVIDER_TITLE_EXISTS },
            { status: 409 }
         )
      }
      console.error(CODE_ADMIN_PAYMENT_PROVIDER_PATCH, error)
      return NextResponse.json(
         { message: CODE_PAYMENT_PROVIDER_SAVE_FAILED },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, { params }: Context) {
   const actor = await requirePermission(
      req,
      CONTRACT_PAYMENT_PROVIDERS,
      WRITE_ACCESS
   )
   if (!actor) return forbidden()
   const { providerId } = await params

   try {
      const existing = await prisma.paymentProvider.findUnique({
         where: { id: providerId },
         select: PROVIDER_SELECT,
      })
      if (!existing)
         return NextResponse.json(
            { message: CODE_PAYMENT_PROVIDER_NOT_FOUND },
            { status: 404 }
         )

      /* Soft disable: `Payment` rows point here, and deleting the row would
         orphan every historical charge. The audit row commits with the
         disable and keeps the pre-delete snapshot (minus the credential),
         because after this the row reads as merely inactive and the trail
         is what says a human retired it. Recorded even when the row was
         already inactive: the delete itself is the event. */
      const provider = await prisma.$transaction(async (tx) => {
         const disabled = await tx.paymentProvider.update({
            where: { id: providerId },
            data: { isActive: false },
            select: {
               ...PROVIDER_SELECT,
               _count: { select: { orders: true } },
            },
         })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_PAYMENT_PROVIDER_DELETE,
            entityType: ENTITY_PAYMENT_PROVIDER,
            entityId: providerId,
            changes: diffFields(auditableProvider(existing), {
               ...auditableProvider(existing),
               isActive: false,
            }),
            metadata: {
               before: {
                  title: existing.title,
                  description: existing.description,
                  websiteUrl: existing.websiteUrl,
                  isActive: existing.isActive,
                  code: existing.code,
                  mode: existing.mode,
                  sandbox: serializeProvider(existing).sandbox,
                  credentialsConfigured: Boolean(existing.credentialsEncrypted),
               },
            },
         })

         return disabled
      })
      return NextResponse.json({
         deleted: true,
         provider: serializeProvider(provider),
      })
   } catch (error) {
      console.error(CODE_ADMIN_PAYMENT_PROVIDER_DELETE, error)
      return NextResponse.json(
         { message: CODE_PAYMENT_PROVIDER_DELETE_FAILED },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
