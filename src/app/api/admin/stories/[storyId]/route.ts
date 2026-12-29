import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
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
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const STORIES = 'stories' as const
const READ = 'read' as const
const WRITE = 'write' as const
const HTTP_NOT_FOUND_STATUS = 404
const HTTP_BAD_REQUEST_STATUS = 400
const HTTP_INTERNAL_ERROR_STATUS = 500
const STORY_NOT_FOUND = 'STORY NOT FOUND' as const
const INVALID_STORY = 'INVALID STORY' as const
const INVALID_SCHEDULE = 'INVALID_SCHEDULE' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const ROOT_PATH = '/' as const
const STORY_GET = '[STORY_GET]' as const
const STORY_PATCH = '[STORY_PATCH]' as const
const STORY_DELETE = '[STORY_DELETE]' as const
const ACTION_STORY_UPDATE = 'STORY_UPDATE' as const
const ACTION_STORY_DELETE = 'STORY_DELETE' as const
const ENTITY_STORY = 'Story' as const

interface AuditableStoryRow {
   caption?: string | null
   image?: string | null
   linkUrl?: string | null
   linkLabel?: string | null
   sortOrder?: number | null
   isActive?: boolean | null
   startsAt?: Date | string | null
   endsAt?: Date | string | null
}

/** The story columns the trail compares. */
function auditableStory(row: AuditableStoryRow) {
   return {
      caption: row.caption ?? null,
      image: row.image ?? null,
      linkUrl: row.linkUrl ?? null,
      linkLabel: row.linkLabel ?? null,
      sortOrder: row.sortOrder ?? null,
      isActive: row.isActive ?? null,
      startsAt:
         row.startsAt instanceof Date
            ? row.startsAt.toISOString()
            : (row.startsAt ?? null),
      endsAt:
         row.endsAt instanceof Date
            ? row.endsAt.toISOString()
            : (row.endsAt ?? null),
   }
}

const storyPatch = z
   .object({
      caption: z.string().trim().min(1).max(LIMIT_120),
      image: mediaUrlSchema,
      linkUrl: z.string().trim().max(LIMIT_300).nullable(),
      linkLabel: z.string().trim().max(LIMIT_60).nullable(),
      sortOrder: z.number().int().min(0).max(LIMIT_100000),
      isActive: z.boolean(),
      startsAt: z.coerce.date().nullable(),
      endsAt: z.coerce.date().nullable(),
   })
   .partial()
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

type RouteContext = Readonly<{ params: Promise<{ storyId: string }> }>

export async function GET(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, STORIES, READ))) return forbidden()

   const { storyId } = await params

   try {
      const story = await prisma.story.findUnique({ where: { id: storyId } })

      if (!story)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, STORY_NOT_FOUND)

      return NextResponse.json(story)
   } catch (error) {
      console.error(STORY_GET, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function PATCHImpl(req: Request, { params }: RouteContext) {
   const actor = await requirePermission(req, STORIES, WRITE)
   if (!actor) return forbidden()

   const { storyId } = await params

   try {
      const data = storyPatch.parse(await req.json())

      const existing = await prisma.story.findUnique({
         where: { id: storyId },
      })

      if (!existing)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, STORY_NOT_FOUND)

      /* The window is judged on the merged row: patching only `endsAt` to
         before the stored `startsAt` is the same invalid schedule. */
      const startsAt =
         data.startsAt === undefined ? existing.startsAt : data.startsAt
      const endsAt = data.endsAt === undefined ? existing.endsAt : data.endsAt
      if (startsAt && endsAt && endsAt <= startsAt) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_SCHEDULE)
      }

      const story = await prisma.$transaction(async (tx) => {
         const updated = await tx.story.update({
            where: { id: storyId },
            data,
         })
         const changes = diffFields(
            auditableStory(existing),
            auditableStory(updated)
         )
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_STORY_UPDATE,
               entityType: ENTITY_STORY,
               entityId: storyId,
               changes,
            })
         }
         return updated
      })

      revalidatePath(ROOT_PATH)

      return NextResponse.json(story)
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_STORY, error)
      }

      console.error(STORY_PATCH, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function DELETEImpl(req: Request, { params }: RouteContext) {
   const actor = await requirePermission(req, STORIES, WRITE)
   if (!actor) return forbidden()

   const { storyId } = await params

   try {
      const existing = await prisma.story.findUnique({
         where: { id: storyId },
      })

      if (!existing)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, STORY_NOT_FOUND)

      /* Delete and its audit row share one transaction, so a failed audit
         insert rolls the delete back instead of erasing the evidence. */
      const story = await prisma.$transaction(async (tx) => {
         const deleted = await tx.story.delete({ where: { id: storyId } })

         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_STORY_DELETE,
            entityType: ENTITY_STORY,
            entityId: storyId,
            metadata: { before: auditableStory(existing) },
         })

         return deleted
      })

      revalidatePath(ROOT_PATH)

      return NextResponse.json(story)
   } catch (error) {
      console.error(STORY_DELETE, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
