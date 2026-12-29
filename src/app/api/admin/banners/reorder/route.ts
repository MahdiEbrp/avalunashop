import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_100000 = 100_000
const HTTP_INTERNAL_ERROR_STATUS = 500
const BANNERS = 'banners' as const
const WRITE = 'write' as const
const HTTP_BAD_REQUEST_STATUS = 400
const DUPLICATE_BANNER_2 = 'DUPLICATE_BANNER' as const
const HTTP_NOT_FOUND_STATUS = 404
const BANNER_NOT_FOUND = 'BANNER NOT FOUND' as const
const ROOT_PATH = '/' as const
const INVALID_REORDER = 'INVALID REORDER' as const
const BANNERS_REORDER_2 = '[BANNERS_REORDER]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const ACTION_BANNER_UPDATE = 'BANNER_UPDATE' as const
const ENTITY_BANNER = 'Banner' as const
/* Sequential updates plus one audit row per moved banner can outlast
   Prisma's 5s interactive-transaction default on a full batch. */
const TX_MAX_WAIT_MS = 10_000
const TX_TIMEOUT_MS = 30_000

const reorderSchema = z.object({
   items: z
      .array(
         z.object({
            id: z.string().min(1),
            sortOrder: z.number().int().min(0).max(LIMIT_100000),
         })
      )
      .min(1)
      .max(HTTP_INTERNAL_ERROR_STATUS),
})

/** Persists banner ordering in one transaction. */
async function PATCHImpl(req: Request) {
   const actor = await requirePermission(req, BANNERS, WRITE)
   if (!actor) return forbidden()

   try {
      const { items } = reorderSchema.parse(await req.json())
      const ids = items.map((item) => item.id)
      if (new Set(ids).size !== ids.length) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, DUPLICATE_BANNER_2)
      }
      const found = await prisma.banner.count({
         where: { id: { in: ids } },
      })
      if (found !== ids.length) {
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, BANNER_NOT_FOUND)
      }

      /* The stored order, for the diff: an item resent at its current
         position is a no-op and leaves no row. */
      const existing = await prisma.banner.findMany({
         where: { id: { in: ids } },
         select: { id: true, sortOrder: true },
      })
      const beforeById = new Map(existing.map((row) => [row.id, row]))
      await prisma.$transaction(
         async (tx) => {
            for (const item of items) {
               await tx.banner.update({
                  where: { id: item.id },
                  data: { sortOrder: item.sortOrder },
               })
               const changes = diffFields(
                  { sortOrder: beforeById.get(item.id)?.sortOrder ?? null },
                  { sortOrder: item.sortOrder }
               )
               if (changes) {
                  await recordAudit(tx, {
                     actorId: actor.id,
                     actorRole: auditActorRole(actor.roles),
                     action: ACTION_BANNER_UPDATE,
                     entityType: ENTITY_BANNER,
                     entityId: item.id,
                     changes,
                     metadata: { reorder: true, batchSize: items.length },
                  })
               }
            }
         },
         { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS }
      )

      revalidatePath(ROOT_PATH)
      return NextResponse.json({ updated: items.length })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         if (error instanceof ZodError) {
            return getErrorResponse(
               HTTP_BAD_REQUEST_STATUS,
               INVALID_REORDER,
               error
            )
         }
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_REORDER)
      }
      console.error(BANNERS_REORDER_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
