import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { deleteProviderMedia } from '@/lib/media-provider'
import { findMediaUsage } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PRODUCT = 'product' as const
const BRAND = 'brand' as const
const CATEGORY = 'category' as const
const BANNER = 'banner' as const
const BLOG = 'blog' as const
const CONTENT = 'content' as const
const OTHER = 'other' as const
const LIMIT_180 = 180
const HTTP_INTERNAL_ERROR_STATUS = 500
const EMPTY_MEDIA_PATCH_2 = 'EMPTY_MEDIA_PATCH' as const
const MEDIA = 'media' as const
const READ = 'read' as const
const HTTP_NOT_FOUND_STATUS = 404
const MEDIA_NOT_FOUND_2 = 'MEDIA_NOT_FOUND' as const
const ADMIN_MEDIA_DETAIL_GET_2 = '[ADMIN_MEDIA_DETAIL_GET]' as const
const MEDIA_LIBRARY_UNAVAILABLE_2 = 'MEDIA_LIBRARY_UNAVAILABLE' as const
const DELETE_2 = 'delete' as const
const FORCE = 'force' as const
const TRUE = 'true' as const
const MEDIA_IN_USE_2 = 'MEDIA_IN_USE' as const
const MEDIA_DELETE_2 = 'MEDIA_DELETE' as const
const MEDIA_ASSET = 'MediaAsset' as const
const ADMIN_MEDIA_DETAIL_DELETE_2 = '[ADMIN_MEDIA_DETAIL_DELETE]' as const
const MEDIA_DELETE_FAILED_2 = 'MEDIA_DELETE_FAILED' as const
const WRITE = 'write' as const
const MEDIA_UPDATE_2 = 'MEDIA_UPDATE' as const
const HTTP_BAD_REQUEST_STATUS = 400
const INVALID_MEDIA_PATCH_2 = 'INVALID_MEDIA_PATCH' as const
const ADMIN_MEDIA_DETAIL_PATCH_2 = '[ADMIN_MEDIA_DETAIL_PATCH]' as const
const MEDIA_UPDATE_FAILED_2 = 'MEDIA_UPDATE_FAILED' as const

const folderSchema = z.enum([
   PRODUCT,
   BRAND,
   CATEGORY,
   BANNER,
   BLOG,
   CONTENT,
   OTHER,
])
const patchSchema = z
   .object({
      name: z.string().trim().min(1).max(LIMIT_180).optional(),
      alt: z
         .string()
         .trim()
         .max(HTTP_INTERNAL_ERROR_STATUS)
         .nullable()
         .optional(),
      folder: folderSchema.nullable().optional(),
   })
   .refine((data) => Object.keys(data).length > 0, EMPTY_MEDIA_PATCH_2)

interface RouteContext {
   params: Promise<{ id: string }>
}

export async function GET(request: Request, context: RouteContext) {
   if (!(await requirePermission(request, MEDIA, READ))) return forbidden()
   const { id } = await context.params

   try {
      /* Soft-deleted rows stay readable so the explorer's trash view can
         show where a file was used before it is hard-deleted. */
      const asset = await prisma.mediaAsset.findFirst({ where: { id } })
      if (!asset)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, MEDIA_NOT_FOUND_2)
      const usage = await findMediaUsage(asset)
      return NextResponse.json(
         { asset, usage },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error(ADMIN_MEDIA_DETAIL_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         MEDIA_LIBRARY_UNAVAILABLE_2
      )
   }
}

/**
 * Hard delete: remove the bytes from Blob/Cloudinary, then the DB record.
 * An in-use file needs `confirmInUse=1` on top of `mode=hard` — the UI only
 * sends it after the operator ticks «با وجود استفاده حذف شود» next to the
 * named usages. When the provider confirms the object is already gone, or
 * the provider is no longer configured at all, the record is still cleaned
 * and the outcome is reported (`providerStatus`) instead of trapping the
 * operator with an undeletable row; any other provider failure aborts and
 * keeps the record so the delete can be retried.
 */
async function hardDelete(
   actorId: string,
   actorRoles: readonly string[],
   id: string,
   confirmInUse: boolean
) {
   const asset = await prisma.mediaAsset.findFirst({ where: { id } })
   if (!asset) return getErrorResponse(HTTP_NOT_FOUND_STATUS, MEDIA_NOT_FOUND_2)
   const usage = await findMediaUsage(asset)
   if (usage.length > 0 && !confirmInUse) {
      return NextResponse.json(
         { message: MEDIA_IN_USE_2, usage },
         { status: 409 }
      )
   }

   let providerStatus: 'deleted' | 'already-gone' | 'not-configured'
   try {
      providerStatus = await deleteProviderMedia(
         asset.provider,
         asset.pathname,
         asset.url,
         asset.mime
      )
   } catch (error) {
      if (
         error instanceof Error &&
         error.message === 'MEDIA_SOURCE_NOT_CONFIGURED'
      ) {
         providerStatus = 'not-configured'
      } else {
         console.error('[ADMIN_MEDIA_HARD_DELETE_PROVIDER]', { id, error })
         return NextResponse.json(
            { message: 'MEDIA_PROVIDER_DELETE_FAILED', usage },
            { status: 502 }
         )
      }
   }

   await prisma.$transaction(async (tx) => {
      await tx.mediaAsset.delete({ where: { id } })
      await recordAudit(tx, {
         actorId,
         actorRole: auditActorRole(actorRoles),
         action: 'MEDIA_HARD_DELETE',
         entityType: MEDIA_ASSET,
         entityId: id,
         changes: {
            providerObject: { from: 'present', to: providerStatus },
         },
         metadata: {
            provider: asset.provider,
            pathname: asset.pathname,
            name: asset.name,
            forcedInUse: usage.length > 0,
            usage: usage.map(({ kind, id: usageId, label }) => ({
               kind,
               id: usageId,
               label,
            })),
         },
      })
   })
   return NextResponse.json({ id, hardDeleted: true, providerStatus, usage })
}

async function DELETEImpl(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, MEDIA, DELETE_2)
   if (!actor) return forbidden()
   const { id } = await context.params
   const params = new URL(request.url).searchParams

   try {
      if (params.get('mode') === 'hard') {
         return await hardDelete(
            actor.id,
            actor.roles,
            id,
            params.get('confirmInUse') === '1'
         )
      }
      const asset = await prisma.mediaAsset.findFirst({
         where: { id, deletedAt: null },
      })
      if (!asset)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, MEDIA_NOT_FOUND_2)
      const usage = await findMediaUsage(asset)
      if (usage.length > 0 && params.get(FORCE) !== TRUE) {
         return NextResponse.json(
            { message: MEDIA_IN_USE_2, usage },
            { status: 409 }
         )
      }
      const deletedAt = new Date()
      await prisma.$transaction(async (tx) => {
         await tx.mediaAsset.update({ where: { id }, data: { deletedAt } })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: MEDIA_DELETE_2,
            entityType: MEDIA_ASSET,
            entityId: id,
            changes: { deletedAt: { from: null, to: deletedAt.toISOString() } },
         })
      })
      return NextResponse.json({ id, deletedAt: deletedAt.toISOString() })
   } catch (error) {
      console.error(ADMIN_MEDIA_DETAIL_DELETE_2, error)
      return getErrorResponse(HTTP_INTERNAL_ERROR_STATUS, MEDIA_DELETE_FAILED_2)
   }
}

async function PATCHImpl(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, MEDIA, WRITE)
   if (!actor) return forbidden()
   const { id } = await context.params

   try {
      const input = patchSchema.parse(await request.json())
      const result = await prisma.$transaction(async (tx) => {
         const before = await tx.mediaAsset.findFirst({
            where: { id, deletedAt: null },
         })
         if (!before) return null

         const after = await tx.mediaAsset.update({
            where: { id },
            data: input,
         })
         const changes = diffFields(
            { name: before.name, alt: before.alt, folder: before.folder },
            { name: after.name, alt: after.alt, folder: after.folder }
         )
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: MEDIA_UPDATE_2,
               entityType: MEDIA_ASSET,
               entityId: id,
               changes,
            })
         }
         return after
      })
      if (!result)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, MEDIA_NOT_FOUND_2)
      return NextResponse.json(result)
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(
            HTTP_BAD_REQUEST_STATUS,
            INVALID_MEDIA_PATCH_2,
            error
         )
      }
      console.error(ADMIN_MEDIA_DETAIL_PATCH_2, error)
      return getErrorResponse(HTTP_INTERNAL_ERROR_STATUS, MEDIA_UPDATE_FAILED_2)
   }
}

export const DELETE = withBrowserMutationReceipt(DELETEImpl)
export const PATCH = withBrowserMutationReceipt(PATCHImpl)
