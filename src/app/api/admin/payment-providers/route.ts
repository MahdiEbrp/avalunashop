import {
   PROVIDER_SELECT,
   type ProviderRow,
   credentialRejection,
   sealMerchantKey,
   serializeProvider,
} from '@/lib/admin/payment-providers'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import {
   PAYMENT_ADAPTER_CODES,
   paymentProviderConfigError,
} from '@/lib/providers/payment'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_80 = 80
const MAX_DESCRIPTION_500 = 500
const MAX_WEBSITE_URL_300 = 300
const CONTRACT_LIVE = 'Live' as const
const CONTRACT_FAKE = 'Fake' as const
const CONTRACT_PAYMENT_PROVIDERS = 'payment-providers' as const
const WRITE_ACCESS = 'write' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const CODE_ADMIN_PAYMENT_PROVIDERS_GET =
   '[ADMIN_PAYMENT_PROVIDERS_GET]' as const
const CODE_PAYMENT_PROVIDERS_READ_FAILED =
   'PAYMENT_PROVIDERS_READ_FAILED' as const
const CODE_INVALID_PAYMENT_PROVIDER = 'INVALID_PAYMENT_PROVIDER' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_PAYMENT_PROVIDER_TITLE_EXISTS =
   'PAYMENT_PROVIDER_TITLE_EXISTS' as const
const CODE_ADMIN_PAYMENT_PROVIDERS_POST =
   '[ADMIN_PAYMENT_PROVIDERS_POST]' as const
const CODE_PAYMENT_PROVIDER_SAVE_FAILED =
   'PAYMENT_PROVIDER_SAVE_FAILED' as const
const ACTION_PAYMENT_PROVIDER_CREATE = 'PAYMENT_PROVIDER_CREATE' as const
const ENTITY_PAYMENT_PROVIDER = 'PaymentProvider' as const

const providerSchema = z.object({
   title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_80),
   description: z
      .string()
      .trim()
      .max(MAX_DESCRIPTION_500)
      .nullable()
      .optional(),
   websiteUrl: z.url().max(MAX_WEBSITE_URL_300).nullable().optional(),
   isActive: z.boolean().default(false),
   sandbox: z.boolean().default(true),
   merchantKey: z.string().trim().max(MAX_DESCRIPTION_500).optional(),
   /**
    * Which registered adapter serves this row.
    *
    * This is the field whose absence was the bug: `code` was hard-coded to
    * `null`, so a provider created through this endpoint could never be resolved
    * by the payment route — which looks the row up by `code = 'tabapay'` — and a
    * fresh install could not take a payment at all. The adapter is now chosen
    * explicitly, and only a code from `PAYMENT_ADAPTER_CODES` is accepted, so a
    * row cannot claim an adapter the shop does not have.
    */
   code: z.enum(PAYMENT_ADAPTER_CODES),
   /** `Fake` records a settlement locally instead of charging a card. */
   mode: z.enum([CONTRACT_LIVE, CONTRACT_FAKE]).default(CONTRACT_LIVE),
})

async function isAdmin(req: Request) {
   return Boolean(
      await requirePermission(req, CONTRACT_PAYMENT_PROVIDERS, WRITE_ACCESS)
   )
}

export async function GET(req: Request) {
   if (!(await isAdmin(req))) return forbidden()

   try {
      const providers = await prisma.paymentProvider.findMany({
         orderBy: [{ isActive: SORT_DESCENDING }, { title: SORT_ASCENDING }],
         select: { ...PROVIDER_SELECT, _count: { select: { orders: true } } },
      })
      return NextResponse.json(
         providers.map((provider: ProviderRow) => serializeProvider(provider)),
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error(CODE_ADMIN_PAYMENT_PROVIDERS_GET, error)
      return NextResponse.json(
         { message: CODE_PAYMENT_PROVIDERS_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await requirePermission(
      req,
      CONTRACT_PAYMENT_PROVIDERS,
      WRITE_ACCESS
   )
   if (!actor) return forbidden()

   try {
      const input = providerSchema.parse(await req.json())

      /* `code` and `mode` must agree, and the fake is never storable in
         production: `code='fake'` with the default `mode='Live'` used to
         pass this endpoint and then settle checkouts for free, because
         adapter selection is by code. Refuse the row, not just its use. */
      if (paymentProviderConfigError(input.code, input.mode)) {
         return NextResponse.json(
            { message: CODE_INVALID_PAYMENT_PROVIDER },
            { status: 400 }
         )
      }

      /* A fake adapter has no credentials to protect: it never leaves the
         process. Requiring a merchant key for it would be a lie about what the
         key is for, and would stop a development install from switching the
         gateway on at all. */
      const needsCredentials = input.mode === CONTRACT_LIVE
      if (needsCredentials && !input.merchantKey) {
         return credentialRejection()
      }

      const credentialsEncrypted = sealMerchantKey(input.merchantKey, null)
      if (input.merchantKey && credentialsEncrypted === null) {
         return credentialRejection()
      }
      /* No third check here. A key that sealed is a key that reads: both go
         through the same `encryptionKey()`, so "sealed but unreadable" cannot
         happen on the create path — the earlier `credentialsEncrypted === null`
         check is what catches a missing or broken server key. Re-asking the
         question produced an unreachable branch, and an active *fake* row (which
         has no key by design) must not be refused by it. */

      /* Create and audit commit together: a gateway row without its trail
         entry (or the reverse) is exactly the hole the audit log exists to
         prevent. A duplicate title still surfaces as P2002 from inside the
         transaction, so the 409 mapping below is unchanged. */
      const provider = await prisma.$transaction(async (tx) => {
         const created = await tx.paymentProvider.create({
            data: {
               title: input.title,
               description: input.description ?? null,
               websiteUrl: input.websiteUrl ?? null,
               isActive: input.isActive,
               code: input.code,
               mode: input.mode,
               settings: { sandbox: input.sandbox },
               credentialsEncrypted,
               ...(input.merchantKey
                  ? { credentialsUpdatedAt: new Date() }
                  : {}),
            },
            select: {
               ...PROVIDER_SELECT,
               _count: { select: { orders: true } },
            },
         })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_PAYMENT_PROVIDER_CREATE,
            entityType: ENTITY_PAYMENT_PROVIDER,
            entityId: created.id,
            /* Snapshot of what was added, minus the credential itself: the
               trail records that a key was configured, never the key. */
            metadata: {
               after: {
                  title: created.title,
                  description: created.description,
                  websiteUrl: created.websiteUrl,
                  isActive: created.isActive,
                  code: created.code,
                  mode: created.mode,
                  sandbox: input.sandbox,
                  credentialsConfigured: Boolean(input.merchantKey),
               },
            },
         })

         return created
      })
      return NextResponse.json(serializeProvider(provider), { status: 201 })
   } catch (error) {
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
      console.error(CODE_ADMIN_PAYMENT_PROVIDERS_POST, error)
      return NextResponse.json(
         { message: CODE_PAYMENT_PROVIDER_SAVE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
