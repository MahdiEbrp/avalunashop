import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import {
   type MediaProviderId,
   configuredMediaProviders,
} from '@/lib/media-provider'
import { findMediaUsageForAssets } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const PAGE_SIZE = 48
const querySchema = z.object({
   source: z.enum(['blob', 'cloudinary']).optional(),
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
   unused: z.enum(['0', '1']).optional(),
   from: z.iso.datetime().optional(),
   to: z.iso.datetime().optional(),
   minBytes: z.coerce.number().int().min(0).max(100_000_000).optional(),
   includeVideos: z.enum(['0', '1']).optional(),
   sort: z
      .enum(['newest', 'oldest', 'largest', 'smallest', 'name'])
      .default('newest'),
   cursor: z.string().min(1).max(128).optional(),
})

type MediaFilters = z.infer<typeof querySchema>
type SelectedMediaFilters = Omit<MediaFilters, 'source'> & {
   source: NonNullable<MediaFilters['source']>
}

function providerId(source: SelectedMediaFilters['source']): MediaProviderId {
   return source === 'blob' ? 'Blob' : 'Cloudinary'
}

function orderBy(sort: MediaFilters['sort']) {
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

function parseFilters(request: Request) {
   const params = new URL(request.url).searchParams
   return querySchema.safeParse({
      source: params.get('source') ?? params.get('provider') ?? undefined,
      q: params.get('q') ?? undefined,
      folder: params.get('folder') ?? undefined,
      unused: params.get('unused') ?? undefined,
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
      minBytes: params.get('minBytes') ?? undefined,
      includeVideos: params.get('includeVideos') ?? undefined,
      sort: params.get('sort') ?? undefined,
      cursor: params.get('cursor') ?? undefined,
   })
}

function whereFor(filters: SelectedMediaFilters) {
   return {
      deletedAt: null,
      provider: providerId(filters.source),
      ...(filters.includeVideos === '1'
         ? {}
         : { mime: { startsWith: 'image/' } }),
      ...(filters.folder ? { folder: filters.folder } : {}),
      ...(filters.q
         ? {
              OR: [
                 {
                    name: { contains: filters.q, mode: 'insensitive' as const },
                 },
                 { alt: { contains: filters.q, mode: 'insensitive' as const } },
                 { url: { contains: filters.q, mode: 'insensitive' as const } },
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
   }
}

async function listAssets(filters: SelectedMediaFilters) {
   const rows = await prisma.mediaAsset.findMany({
      where: whereFor(filters),
      orderBy: orderBy(filters.sort),
      take: PAGE_SIZE + 1,
      ...(filters.cursor ? { cursor: { id: filters.cursor }, skip: 1 } : {}),
   })
   const hasMore = rows.length > PAGE_SIZE
   const page = rows.slice(0, PAGE_SIZE)
   const usageById = await findMediaUsageForAssets(page)
   const visible =
      filters.unused === '1'
         ? page.filter((asset) => (usageById.get(asset.id)?.length ?? 0) === 0)
         : page

   return {
      source: filters.source,
      assets: visible.map((asset) => ({
         id: asset.id,
         provider: asset.provider.toLowerCase(),
         url: asset.url,
         pathname: asset.pathname,
         name: asset.name,
         alt: asset.alt,
         folder: asset.folder,
         mime: asset.mime,
         width: asset.width,
         height: asset.height,
         uploadedAt: asset.createdAt.toISOString(),
         size: asset.bytes,
         usageCount: usageById.get(asset.id)?.length ?? 0,
      })),
      nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
   }
}

/** Browse the indexed media library; provider credentials never reach callers. */
export async function GET(request: Request) {
   const actor = await requirePermission(request, 'media', 'read')
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-media-library', clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const parsed = parseFilters(request)
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_MEDIA_QUERY' },
         { status: 400 }
      )
   }

   try {
      if (parsed.data.source === undefined) {
         const providers = await configuredMediaProviders()
         return NextResponse.json(
            { sources: providers.map((provider) => provider.toLowerCase()) },
            { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
         )
      }

      const source = parsed.data.source
      if (!source) {
         return NextResponse.json(
            { message: 'INVALID_MEDIA_QUERY' },
            { status: 400 }
         )
      }
      return NextResponse.json(await listAssets({ ...parsed.data, source }), {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error('[ADMIN_MEDIA_GET]', error)
      return NextResponse.json(
         { message: 'MEDIA_LIBRARY_UNAVAILABLE' },
         { status: 500 }
      )
   }
}
