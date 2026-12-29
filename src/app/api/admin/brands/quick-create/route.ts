import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_100 = 100
const MAX_DESCRIPTION_500 = 500
const CONTRACT_BRANDS = 'brands' as const
const WRITE_ACCESS = 'write' as const
const CASE_INSENSITIVE = 'insensitive' as const
const CODE_INVALID_BRAND = 'INVALID_BRAND' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_ADMIN_BRANDS_QUICK_CREATE = '[ADMIN_BRANDS_QUICK_CREATE]' as const
const CODE_BRAND_CREATE_FAILED = 'BRAND_CREATE_FAILED' as const
const ACTION_BRAND_CREATE = 'BRAND_CREATE' as const
const ENTITY_BRAND = 'Brand' as const

/**
 * `POST /api/admin/brands/quick-create`
 *
 * The wizard's "brand not in the list? create it" action. Find-or-create by
 * title: if a brand with the same title already exists (exact match, trimmed,
 * case-insensitive) it is returned with `created: false` and NO duplicate is
 * written — the wizard can then select it without leaving the product form.
 * A concurrent double-submit is handled via the unique title constraint: the
 * loser of the race re-reads the winner's row.
 */

const quickCreateSchema = z.object({
   title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_100),
   description: z
      .string()
      .trim()
      .max(MAX_DESCRIPTION_500)
      .optional()
      .nullable(),
   logo: mediaUrlSchema.optional().nullable(),
})

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, CONTRACT_BRANDS, WRITE_ACCESS)
   if (!actor) return forbidden()

   /* Declared outside the try so the P2002 race handler can re-read by the
      same title the request asked for. */
   let title = ''

   try {
      const input = quickCreateSchema.parse(await req.json())
      title = input.title

      const existing = await prisma.brand.findFirst({
         where: { title: { equals: title, mode: CASE_INSENSITIVE } },
      })
      if (existing) {
         return NextResponse.json({ ...existing, created: false })
      }

      /* Only the create branch is audited: returning an existing brand
         (`created: false` above, or the P2002 race loser below) changed
         nothing, so it leaves no row. */
      const brand = await prisma.$transaction(async (tx) => {
         const created = await tx.brand.create({
            data: {
               title: input.title,
               description: input.description ?? null,
               logo: input.logo ?? null,
            },
         })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_BRAND_CREATE,
            entityType: ENTITY_BRAND,
            entityId: created.id,
            metadata: {
               after: {
                  title: created.title,
                  description: created.description ?? null,
                  logo: created.logo ?? null,
               },
               quickCreate: true,
            },
         })
         return created
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ ...brand, created: true }, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_BRAND },
            { status: 400 }
         )
      }
      if (
         title &&
         typeof error === 'object' &&
         error !== null &&
         CONTRACT_CODE in error &&
         error.code === CONTRACT_P2002
      ) {
         /* Lost a race with a parallel submit: return the winner. */
         const existing = await prisma.brand.findFirst({
            where: { title: { equals: title, mode: CASE_INSENSITIVE } },
         })
         if (existing) {
            return NextResponse.json({ ...existing, created: false })
         }
      }
      console.error(CODE_ADMIN_BRANDS_QUICK_CREATE, error)
      return NextResponse.json(
         { message: CODE_BRAND_CREATE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
