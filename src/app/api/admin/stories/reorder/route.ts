import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_100000 = 100_000
const LIMIT_500 = 500
const HTTP_INTERNAL_ERROR_STATUS = 500
const HTTP_BAD_REQUEST_STATUS = 400
const HTTP_NOT_FOUND_STATUS = 404
const STORIES = 'stories' as const
const WRITE = 'write' as const
const DUPLICATE_STORY = 'DUPLICATE_STORY' as const
const STORY_NOT_FOUND = 'STORY NOT FOUND' as const
const ROOT_PATH = '/' as const
const INVALID_REORDER = 'INVALID REORDER' as const
const STORIES_REORDER = '[STORIES_REORDER]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const ACTION_STORY_UPDATE = 'STORY_UPDATE' as const
const ENTITY_STORY = 'Story' as const
/* Sequential updates plus one audit row per moved story can outlast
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
      .max(LIMIT_500),
})

/** Persists story ordering in one transaction. */
async function PATCHImpl(req: Request) {
   const actor = await requirePermission(req, STORIES, WRITE)
   if (!actor) return forbidden()

   try {
      const { items } = reorderSchema.parse(await req.json())
      const ids = items.map((item) => item.id)
      if (new Set(ids).size !== ids.length) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, DUPLICATE_STORY)
      }
      const found = await prisma.story.count({
         where: { id: { in: ids } },
      })
      if (found !== ids.length) {
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, STORY_NOT_FOUND)
      }

      /* The stored order, for the diff: an item resent at its current
         position is a no-op and leaves no row. */
      const existing = await prisma.story.findMany({
         where: { id: { in: ids } },
         select: { id: true, sortOrder: true },
      })
      const beforeById = new Map(existing.map((row) => [row.id, row]))
      await prisma.$transaction(
         async (tx) => {
            for (const item of items) {
               await tx.story.update({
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
                     action: ACTION_STORY_UPDATE,
                     entityType: ENTITY_STORY,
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
      console.error(STORIES_REORDER, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
