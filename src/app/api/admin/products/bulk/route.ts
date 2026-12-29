import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const PERSIAN_REGION_LOCALE = 'fa-IR' as const
const PUBLISH = 'publish' as const
const UNPUBLISH = 'unpublish' as const
const PRODUCTS = 'products' as const
const WRITE = 'write' as const
const PRODUCT_PUBLISH_2 = 'PRODUCT_PUBLISH' as const
const PRODUCT_UNPUBLISH_2 = 'PRODUCT_UNPUBLISH' as const
const PRODUCT = 'Product' as const
const BULK = 'bulk' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_products_bulk_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * Bulk state changes for the products table.
 *
 * Two actions, and deliberately only two: the ones that are a single column on
 * the `Product` row and mean the same thing for every selected item. Anything
 * that needs a per-product decision (editing price, changing variants) is not a
 * bulk action wearing a checkbox — it is N edits, and doing them behind one
 * click is how a wrong price reaches 200 products before anyone notices.
 *
 * The response counts what *actually* changed. `updateMany` returns a count, but
 * the count alone cannot tell «5 rows matched» from «5 rows needed changing», so
 * the ids are resolved first and the audit trail records the real before/after.
 */

const BULK_LIMIT = 200

const bulkSchema = z.object({
   ids: z
      .array(z.string().min(1))
      .min(1, runtimeT('z_min_1_minLine28'))
      .max(
         BULK_LIMIT,
         runtimeT('z_min_1_min_1_maxLine31', {
            value0: BULK_LIMIT.toLocaleString(PERSIAN_REGION_LOCALE),
         })
      ),
   action: z.enum([PUBLISH, UNPUBLISH]),
})

async function POSTImpl(req: Request) {
   const admin = await requirePermission(req, PRODUCTS, WRITE)
   if (!admin) return forbidden()

   let body: unknown
   try {
      body = await req.json()
   } catch {
      return NextResponse.json(
         { error: runtimeT('errorLine45') },
         { status: 400 }
      )
   }

   /* No `try`/`catch` around `parse`: the only error it throws is `ZodError`,
      and re-throwing the rest was a branch nothing could reach — which is a
      branch that never gets tested, and a re-throw that never fires is a
      safety net that must not be trusted. `safeParse` says the same thing
      without a line of unreachable code. */
   const parsed = bulkSchema.safeParse(body)
   if (!parsed.success) {
      /* Every member of the schema carries its own Persian message, so the
         first issue is always a sentence the admin can act on. */
      return NextResponse.json(
         { error: parsed.error.issues[0].message },
         { status: 400 }
      )
   }

   const { ids, action } = parsed.data
   const nextAvailable = action === PUBLISH

   /* Read the rows we are about to touch. Two reasons this is not a single
      `updateMany`: the ids may include a product deleted between the click and
      the request, and `updatedCount` must mean «changed», not «matched». */
   const existing = await prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, isAvailable: true },
   })

   const changing = existing.filter((row) => row.isAvailable !== nextAvailable)

   if (changing.length === 0) {
      return NextResponse.json({
         updated: 0,
         skipped: ids.length - existing.length,
         unchanged: existing.length,
      })
   }

   const changedIds = changing.map((row) => row.id)

   await prisma.$transaction(async (tx) => {
      await tx.product.updateMany({
         where: { id: { in: changedIds } },
         data: { isAvailable: nextAvailable },
      })

      /* One audit row per product, not per request: the trail is read
         per-entity («what happened to this product?»), and a single row with a
         list of ids would answer that question for none of them. */
      for (const row of changing) {
         await recordAudit(tx, {
            actorId: admin.id,
            actorRole: auditActorRole(admin.roles),
            action: nextAvailable ? PRODUCT_PUBLISH_2 : PRODUCT_UNPUBLISH_2,
            entityType: PRODUCT,
            entityId: row.id,
            changes: {
               isAvailable: { from: row.isAvailable, to: nextAvailable },
            },
            metadata: { via: BULK },
         })
      }
   })

   revalidateTag(CATALOG_TAG, { expire: 0 })

   return NextResponse.json({
      updated: changing.length,
      unchanged: existing.length - changing.length,
      /* Selected ids that no longer exist — a stale tab, or a concurrent delete.
         Reported rather than treated as an error: the other rows still changed
         and the admin should be told what did not. */
      skipped: ids.length - existing.length,
   })
}

export const POST = withBrowserMutationReceipt(POSTImpl)
