import { readSecret } from '@/lib/app-secrets'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { saveMediaAsset } from '@/lib/media-assets'
import prisma from '@/lib/prisma'
import { actorRolesOf } from '@/lib/require-permission'
import { sanitizeSvg } from '@/lib/svg-sanitize'
import { put } from '@vercel/blob'

/**
 * Custom SVG icons: sanitized bytes live in `CustomIcon` (source of truth,
 * served by `/api/icons/<id>`); when Vercel Blob is configured a mirror is
 * uploaded and indexed as a MediaAsset so the file also shows in the media
 * explorer. Mirror failure never blocks the icon itself.
 */

export interface CustomIconSummary {
   id: string
   name: string
   viewBox: string
   bytes: number
   createdAt: string
}

export async function listCustomIcons(): Promise<CustomIconSummary[]> {
   const rows = await prisma.customIcon.findMany({
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: {
         id: true,
         name: true,
         viewBox: true,
         bytes: true,
         createdAt: true,
      },
   })
   return rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
   }))
}

export async function createCustomIcon(input: {
   name: string
   svg: string
   actorId: string
   actorRoles?: readonly string[]
}): Promise<CustomIconSummary> {
   const actorRoles = await actorRolesOf(input.actorId, input.actorRoles)
   const sanitized = sanitizeSvg(input.svg)
   const name = input.name.trim().slice(0, 80) || 'icon'
   const icon = await prisma.$transaction(async (tx) => {
      const created = await tx.customIcon.create({
         data: {
            name,
            svg: sanitized.svg,
            viewBox: sanitized.viewBox,
            bytes: sanitized.bytes,
            uploadedBy: input.actorId,
         },
      })
      await recordAudit(tx, {
         actorId: input.actorId,
         actorRole: auditActorRole(actorRoles),
         action: 'CUSTOM_ICON_UPLOAD',
         entityType: 'CustomIcon',
         entityId: created.id,
         changes: { name: { from: null, to: name } },
      })
      return created
   })

   const mediaAssetId = await mirrorToBlob(
      icon.id,
      name,
      sanitized.svg,
      input.actorId,
      actorRoles
   )
   if (mediaAssetId) {
      await prisma.customIcon
         .update({ where: { id: icon.id }, data: { mediaAssetId } })
         .catch(() => null)
   }

   return {
      id: icon.id,
      name: icon.name,
      viewBox: icon.viewBox,
      bytes: icon.bytes,
      createdAt: icon.createdAt.toISOString(),
   }
}

async function mirrorToBlob(
   iconId: string,
   name: string,
   svg: string,
   actorId: string,
   actorRoles: readonly string[]
): Promise<string | null> {
   try {
      const token =
         (await readSecret('blob-read-write-token')) ??
         process.env.BLOB_READ_WRITE_TOKEN?.trim() ??
         null
      if (!token) return null
      const pathname = `media/icons/${iconId}.svg`
      const blob = await put(pathname, svg, {
         access: 'public',
         contentType: 'image/svg+xml',
         token,
         addRandomSuffix: false,
      })
      const asset = await saveMediaAsset(
         {
            provider: 'Blob',
            url: blob.url,
            pathname,
            name: `${name}.svg`,
            mime: 'image/svg+xml',
            bytes: new TextEncoder().encode(svg).length,
            width: null,
            height: null,
            createdAt: new Date(),
            uploadedBy: actorId,
         },
         actorId,
         actorRoles
      )
      await prisma.mediaAsset
         .update({ where: { id: asset.id }, data: { folder: 'content' } })
         .catch(() => null)
      return asset.id
   } catch {
      return null
   }
}

export async function deleteCustomIcon(
   id: string,
   actorId: string,
   actorRoles?: readonly string[]
) {
   const roles = await actorRolesOf(actorId, actorRoles)
   return prisma.$transaction(async (tx) => {
      const existing = await tx.customIcon.findUnique({ where: { id } })
      if (!existing) return false
      await tx.customIcon.delete({ where: { id } })
      await recordAudit(tx, {
         actorId,
         actorRole: auditActorRole(roles),
         action: 'CUSTOM_ICON_DELETE',
         entityType: 'CustomIcon',
         entityId: id,
         changes: { name: { from: existing.name, to: null } },
      })
      return true
   })
}
