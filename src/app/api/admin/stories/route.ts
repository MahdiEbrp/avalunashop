import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_60 = 60
const LIMIT_120 = 120
const LIMIT_300 = 300
const LIMIT_100000 = 100_000
const STORIES = 'stories' as const
const READ = 'read' as const
const WRITE = 'write' as const
const SORT_ASCENDING = 'asc' as const
const SORT_DESCENDING = 'desc' as const
const STORIES_GET = '[STORIES_GET]' as const
const STORIES_POST = '[STORIES_POST]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const HTTP_BAD_REQUEST_STATUS = 400
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const ROOT_PATH = '/' as const
const INVALID_STORY = 'INVALID STORY' as const
const INVALID_SCHEDULE = 'INVALID_SCHEDULE' as const
const ACTION_STORY_CREATE = 'STORY_CREATE' as const
const ENTITY_STORY = 'Story' as const

/**
 * Home stories render in the ring above the hero. They are not part of the
 * catalogue cache, so a write invalidates the home page itself.
 */
const storyBody = z
   .object({
      caption: z.string().trim().min(1).max(LIMIT_120),
      image: mediaUrlSchema,
      linkUrl: z.string().trim().max(LIMIT_300).optional().nullable(),
      linkLabel: z.string().trim().max(LIMIT_60).optional().nullable(),
      sortOrder: z.number().int().min(0).max(LIMIT_100000).optional(),
      isActive: z.boolean().optional(),
      startsAt: z.coerce.date().optional().nullable(),
      endsAt: z.coerce.date().optional().nullable(),
   })
   .refine(
      (value) =>
         !value.startsAt || !value.endsAt || value.endsAt > value.startsAt,
      { message: INVALID_SCHEDULE, path: ['endsAt'] }
   )

export async function GET(req: Request) {
   if (!(await requirePermission(req, STORIES, READ))) return forbidden()

   try {
      const stories = await prisma.story.findMany({
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { createdAt: SORT_DESCENDING },
         ],
      })

      return NextResponse.json(stories)
   } catch (error) {
      console.error(STORIES_GET, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, STORIES, WRITE)
   if (!actor) return forbidden()

   try {
      const data = storyBody.parse(await req.json())
      const story = await prisma.$transaction(async (tx) => {
         const created = await tx.story.create({ data })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_STORY_CREATE,
            entityType: ENTITY_STORY,
            entityId: created.id,
            metadata: {
               after: {
                  caption: created.caption,
                  image: created.image,
                  linkUrl: created.linkUrl ?? null,
                  linkLabel: created.linkLabel ?? null,
                  sortOrder: created.sortOrder ?? null,
                  isActive: created.isActive ?? null,
                  startsAt:
                     created.startsAt instanceof Date
                        ? created.startsAt.toISOString()
                        : (created.startsAt ?? null),
                  endsAt:
                     created.endsAt instanceof Date
                        ? created.endsAt.toISOString()
                        : (created.endsAt ?? null),
               },
            },
         })
         return created
      })

      revalidatePath(ROOT_PATH)

      return NextResponse.json(story)
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_STORY, error)
      }

      console.error(STORIES_POST, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
