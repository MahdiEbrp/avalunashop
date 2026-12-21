import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { diffFields, recordAudit } from '@/lib/audit'
import { findMediaUsage } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const folderSchema = z.enum([
   'product',
   'brand',
   'category',
   'banner',
   'blog',
   'content',
   'other',
])
const patchSchema = z
   .object({
      name: z.string().trim().min(1).max(180).optional(),
      alt: z.string().trim().max(500).nullable().optional(),
      folder: folderSchema.nullable().optional(),
   })
   .refine((data) => Object.keys(data).length > 0, 'EMPTY_MEDIA_PATCH')

interface RouteContext {
   params: Promise<{ id: string }>
}

export async function GET(request: Request, context: RouteContext) {
   if (!(await requirePermission(request, 'media', 'read'))) return forbidden()
   const { id } = await context.params

   try {
      const asset = await prisma.mediaAsset.findFirst({
         where: { id, deletedAt: null },
      })
      if (!asset) return getErrorResponse(404, 'MEDIA_NOT_FOUND')
      const usage = await findMediaUsage(asset)
      return NextResponse.json(
         { asset, usage },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error('[ADMIN_MEDIA_DETAIL_GET]', error)
      return getErrorResponse(500, 'MEDIA_LIBRARY_UNAVAILABLE')
   }
}

export async function DELETE(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, 'media', 'delete')
   if (!actor) return forbidden()
   const { id } = await context.params

   try {
      const asset = await prisma.mediaAsset.findFirst({
         where: { id, deletedAt: null },
      })
      if (!asset) return getErrorResponse(404, 'MEDIA_NOT_FOUND')
      const usage = await findMediaUsage(asset)
      if (
         usage.length > 0 &&
         new URL(request.url).searchParams.get('force') !== 'true'
      ) {
         return NextResponse.json(
            { message: 'MEDIA_IN_USE', usage },
            { status: 409 }
         )
      }
      const deletedAt = new Date()
      await prisma.$transaction(async (tx) => {
         await tx.mediaAsset.update({ where: { id }, data: { deletedAt } })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: 'admin',
            action: 'MEDIA_DELETE',
            entityType: 'MediaAsset',
            entityId: id,
            changes: { deletedAt: { from: null, to: deletedAt.toISOString() } },
         })
      })
      return NextResponse.json({ id, deletedAt: deletedAt.toISOString() })
   } catch (error) {
      console.error('[ADMIN_MEDIA_DETAIL_DELETE]', error)
      return getErrorResponse(500, 'MEDIA_DELETE_FAILED')
   }
}

export async function PATCH(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, 'media', 'write')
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
               actorRole: 'admin',
               action: 'MEDIA_UPDATE',
               entityType: 'MediaAsset',
               entityId: id,
               changes,
            })
         }
         return after
      })
      if (!result) return getErrorResponse(404, 'MEDIA_NOT_FOUND')
      return NextResponse.json(result)
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(400, 'INVALID_MEDIA_PATCH', error)
      }
      console.error('[ADMIN_MEDIA_DETAIL_PATCH]', error)
      return getErrorResponse(500, 'MEDIA_UPDATE_FAILED')
   }
}
