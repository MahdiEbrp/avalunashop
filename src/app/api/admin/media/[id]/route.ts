import { diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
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
const ADMIN = 'admin' as const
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
      const asset = await prisma.mediaAsset.findFirst({
         where: { id, deletedAt: null },
      })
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

async function DELETEImpl(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, MEDIA, DELETE_2)
   if (!actor) return forbidden()
   const { id } = await context.params

   try {
      const asset = await prisma.mediaAsset.findFirst({
         where: { id, deletedAt: null },
      })
      if (!asset)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, MEDIA_NOT_FOUND_2)
      const usage = await findMediaUsage(asset)
      if (
         usage.length > 0 &&
         new URL(request.url).searchParams.get(FORCE) !== TRUE
      ) {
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
            actorRole: ADMIN,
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
               actorRole: ADMIN,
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
