import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import type { ProviderMediaAsset } from '@/lib/media-provider'
import prisma from '@/lib/prisma'
import { actorRolesOf } from '@/lib/require-permission'

const CODE_MEDIA_UPDATE = 'MEDIA_UPDATE' as const
const CODE_MEDIA_UPLOAD = 'MEDIA_UPLOAD' as const
const CONTRACT_MEDIAASSET = 'MediaAsset' as const

export type MediaFolder =
   'product' | 'brand' | 'category' | 'banner' | 'blog' | 'content' | 'other'

export interface PersistMediaAsset extends ProviderMediaAsset {
   uploadedBy: string | null
}

export function saveMediaAsset(
   input: PersistMediaAsset,
   actorId: string,
   actorRoles?: readonly string[]
) {
   return prisma.$transaction(async (tx) => {
      const existing = await tx.mediaAsset.findUnique({
         where: { url: input.url },
         select: {
            id: true,
            provider: true,
            url: true,
            pathname: true,
            name: true,
            alt: true,
            mime: true,
            bytes: true,
            width: true,
            height: true,
            folder: true,
            uploadedBy: true,
            deletedAt: true,
         },
      })
      const asset = await tx.mediaAsset.upsert({
         where: { url: input.url },
         create: {
            provider: input.provider,
            url: input.url,
            pathname: input.pathname,
            name: input.name,
            mime: input.mime,
            bytes: input.bytes,
            width: input.width,
            height: input.height,
            uploadedBy: input.uploadedBy,
            createdAt: input.createdAt,
         },
         update: {
            provider: input.provider,
            pathname: input.pathname,
            mime: input.mime,
            bytes: input.bytes,
            width: input.width,
            height: input.height,
            /* Preserve human-edited name/alt/folder and original uploader. */
            /* An external sync must not undo a deliberate soft-delete. */
         },
      })

      const before = existing
         ? {
              provider: existing.provider,
              pathname: existing.pathname,
              name: existing.name,
              mime: existing.mime,
              bytes: existing.bytes,
              width: existing.width,
              height: existing.height,
              uploadedBy: existing.uploadedBy,
           }
         : null
      const after = {
         provider: asset.provider,
         pathname: asset.pathname,
         name: asset.name,
         mime: asset.mime,
         bytes: asset.bytes,
         width: asset.width,
         height: asset.height,
         uploadedBy: asset.uploadedBy,
      }
      const changes = diffFields(before, after)
      if (changes) {
         /* Callers that already hold the actor pass its roles; the rest
            (blob callback, auto-sync) only carry an id, so read the real
            roles back rather than recording a constant. Only on a change,
            so an unchanged sync page costs no extra query. */
         const roles = await actorRolesOf(actorId, actorRoles)
         await recordAudit(tx, {
            actorId,
            actorRole: auditActorRole(roles),
            action: existing ? CODE_MEDIA_UPDATE : CODE_MEDIA_UPLOAD,
            entityType: CONTRACT_MEDIAASSET,
            entityId: asset.id,
            changes,
         })
      }

      return asset
   })
}
