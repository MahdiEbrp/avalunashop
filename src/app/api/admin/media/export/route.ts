import { findMediaUsageForAssets } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const schema = z.object({
   source: z.enum(['blob', 'cloudinary']).optional(),
   provider: z.enum(['blob', 'cloudinary']).optional(),
   unused: z.enum(['0', '1']).optional(),
   sort: z.enum(['newest', 'oldest', 'largest', 'smallest', 'name']).optional(),
   q: z.string().trim().max(200).optional(),
   folder: z
      .enum([
         'product',
         'brand',
         'category',
         'banner',
         'blog',
         'content',
         'other',
      ])
      .optional(),
   from: z.iso.datetime().optional(),
   to: z.iso.datetime().optional(),
   minBytes: z.coerce.number().int().min(0).max(100_000_000).optional(),
})

function orderBy(sort: string | undefined) {
   switch (sort) {
      case 'oldest': {
         return [{ createdAt: 'asc' as const }, { id: 'asc' as const }]
      }
      case 'largest': {
         return [{ bytes: 'desc' as const }, { id: 'asc' as const }]
      }
      case 'smallest': {
         return [{ bytes: 'asc' as const }, { id: 'asc' as const }]
      }
      case 'name': {
         return [{ name: 'asc' as const }, { id: 'asc' as const }]
      }
      default: {
         return [{ createdAt: 'desc' as const }, { id: 'desc' as const }]
      }
   }
}

function csvCell(value: string | number | Date | null) {
   let text = value instanceof Date ? value.toISOString() : String(value ?? '')
   const firstCharacter = text.trimStart().at(0)
   if (firstCharacter && '=+-@\t\r'.includes(firstCharacter)) text = `'${text}`
   return `"${text.replaceAll('"', '""')}"`
}

export async function GET(request: Request) {
   if (!(await requirePermission(request, 'media', 'read'))) return forbidden()
   const params = new URL(request.url).searchParams
   const parsed = schema.safeParse(Object.fromEntries(params.entries()))
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_QUERY' },
         { status: 400 }
      )
   }
   const filters = parsed.data
   try {
      const assets = await prisma.mediaAsset.findMany({
         where: {
            deletedAt: null,
            ...((filters.source ?? filters.provider)
               ? {
                    provider:
                       (filters.source ?? filters.provider) === 'blob'
                          ? 'Blob'
                          : 'Cloudinary',
                 }
               : {}),
            ...(filters.folder ? { folder: filters.folder } : {}),
            ...(filters.q
               ? {
                    OR: [
                       {
                          name: {
                             contains: filters.q,
                             mode: 'insensitive' as const,
                          },
                       },
                       {
                          alt: {
                             contains: filters.q,
                             mode: 'insensitive' as const,
                          },
                       },
                       {
                          url: {
                             contains: filters.q,
                             mode: 'insensitive' as const,
                          },
                       },
                    ],
                 }
               : {}),
            ...(filters.from || filters.to
               ? {
                    createdAt: {
                       ...(filters.from ? { gte: new Date(filters.from) } : {}),
                       ...(filters.to ? { lte: new Date(filters.to) } : {}),
                    },
                 }
               : {}),
            ...(filters.minBytes === undefined
               ? {}
               : { bytes: { gte: filters.minBytes } }),
         },
         orderBy: orderBy(filters.sort),
         take: 10_000,
      })
      let visibleAssets = assets
      if (filters.unused === '1') {
         const usageById = await findMediaUsageForAssets(assets)
         visibleAssets = assets.filter(
            (asset) => (usageById.get(asset.id)?.length ?? 0) === 0
         )
      }
      const header = [
         'id',
         'provider',
         'name',
         'alt',
         'folder',
         'url',
         'mime',
         'bytes',
         'width',
         'height',
         'uploadedAt',
      ]
      const rows = visibleAssets.map((asset) => [
         asset.id,
         asset.provider,
         asset.name,
         asset.alt,
         asset.folder,
         asset.url,
         asset.mime,
         asset.bytes,
         asset.width,
         asset.height,
         asset.createdAt,
      ])
      const csv = [header, ...rows]
         .map((row) => row.map((cell) => csvCell(cell)).join(','))
         .join('\r\n')
      return new Response(`\uFEFF${csv}`, {
         headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': 'attachment; filename="media-library.csv"',
            'Cache-Control': 'no-store',
         },
      })
   } catch (error) {
      console.error('[ADMIN_MEDIA_EXPORT]', error)
      return NextResponse.json(
         { message: 'MEDIA_EXPORT_FAILED' },
         { status: 500 }
      )
   }
}
