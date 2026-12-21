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
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const BLOB = 'blob' as const
const CLOUDINARY = 'cloudinary' as const
const HTTP_OK_STATUS = 200
const PRODUCT = 'product' as const
const BRAND = 'brand' as const
const CATEGORY = 'category' as const
const BANNER = 'banner' as const
const BLOG = 'blog' as const
const CONTENT = 'content' as const
const OTHER = 'other' as const
const ZERO = '0' as const
const ENABLED_QUERY_VALUE = '1' as const
const LIMIT_100000000 = 100_000_000
const NEWEST = 'newest' as const
const OLDEST = 'oldest' as const
const LARGEST = 'largest' as const
const SMALLEST = 'smallest' as const
const NAME = 'name' as const
const LIMIT_128 = 128
const BLOB_2 = 'Blob' as const
const CLOUDINARY_2 = 'Cloudinary' as const
const SORT_ASCENDING = 'asc' as const
const SORT_DESCENDING = 'desc' as const
const SOURCE = 'source' as const
const PROVIDER = 'provider' as const
const Q_Q_PARAMS_GET_Q_UN = 'q' as const
const FOLDER = 'folder' as const
const UNUSED = 'unused' as const
const FROM = 'from' as const
const TO_TO_PARAMS_GET_TO = 'to' as const
const MIN_BYTES = 'minBytes' as const
const INCLUDE_VIDEOS = 'includeVideos' as const
const SORT = 'sort' as const
const CURSOR = 'cursor' as const
const IMAGE = 'image/' as const
const INSENSITIVE = 'insensitive' as const
const MEDIA = 'media' as const
const READ = 'read' as const
const ADMIN_MEDIA_LIBRARY = 'admin-media-library' as const
const INVALID_MEDIA_QUERY_2 = 'INVALID_MEDIA_QUERY' as const
const ADMIN_MEDIA_GET_2 = '[ADMIN_MEDIA_GET]' as const
const MEDIA_LIBRARY_UNAVAILABLE_2 = 'MEDIA_LIBRARY_UNAVAILABLE' as const

const PAGE_SIZE = 48
const querySchema = z.object({
   source: z.enum([BLOB, CLOUDINARY]).optional(),
   q: z.string().trim().max(HTTP_OK_STATUS).optional(),
   folder: z
      .enum([PRODUCT, BRAND, CATEGORY, BANNER, BLOG, CONTENT, OTHER])
      .optional(),
   unused: z.enum([ZERO, ENABLED_QUERY_VALUE]).optional(),
   from: z.iso.datetime().optional(),
   to: z.iso.datetime().optional(),
   minBytes: z.coerce.number().int().min(0).max(LIMIT_100000000).optional(),
   includeVideos: z.enum([ZERO, ENABLED_QUERY_VALUE]).optional(),
   sort: z.enum([NEWEST, OLDEST, LARGEST, SMALLEST, NAME]).default(NEWEST),
   cursor: z.string().min(1).max(LIMIT_128).optional(),
})

type MediaFilters = z.infer<typeof querySchema>
type SelectedMediaFilters = Omit<MediaFilters, 'source'> & {
   source: NonNullable<MediaFilters['source']>
}

function providerId(source: SelectedMediaFilters['source']): MediaProviderId {
   return source === BLOB ? BLOB_2 : CLOUDINARY_2
}

function orderBy(sort: MediaFilters['sort']) {
   switch (sort) {
      case OLDEST: {
         return [{ createdAt: SORT_ASCENDING }, { id: SORT_ASCENDING }]
      }
      case LARGEST: {
         return [{ bytes: SORT_DESCENDING }, { id: SORT_ASCENDING }]
      }
      case SMALLEST: {
         return [{ bytes: SORT_ASCENDING }, { id: SORT_ASCENDING }]
      }
      case NAME: {
         return [{ name: SORT_ASCENDING }, { id: SORT_ASCENDING }]
      }
      default: {
         return [{ createdAt: SORT_DESCENDING }, { id: SORT_DESCENDING }]
      }
   }
}

function parseFilters(request: Request) {
   const params = new URL(request.url).searchParams
   return querySchema.safeParse({
      source: params.get(SOURCE) ?? params.get(PROVIDER) ?? undefined,
      q: params.get(Q_Q_PARAMS_GET_Q_UN) ?? undefined,
      folder: params.get(FOLDER) ?? undefined,
      unused: params.get(UNUSED) ?? undefined,
      from: params.get(FROM) ?? undefined,
      to: params.get(TO_TO_PARAMS_GET_TO) ?? undefined,
      minBytes: params.get(MIN_BYTES) ?? undefined,
      includeVideos: params.get(INCLUDE_VIDEOS) ?? undefined,
      sort: params.get(SORT) ?? undefined,
      cursor: params.get(CURSOR) ?? undefined,
   })
}

function whereFor(filters: SelectedMediaFilters) {
   return {
      deletedAt: null,
      provider: providerId(filters.source),
      ...(filters.includeVideos === ENABLED_QUERY_VALUE
         ? {}
         : { mime: { startsWith: IMAGE } }),
      ...(filters.folder ? { folder: filters.folder } : {}),
      ...(filters.q
         ? {
              OR: [
                 {
                    name: { contains: filters.q, mode: INSENSITIVE },
                 },
                 { alt: { contains: filters.q, mode: INSENSITIVE } },
                 { url: { contains: filters.q, mode: INSENSITIVE } },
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
      filters.unused === ENABLED_QUERY_VALUE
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
   const actor = await requirePermission(request, MEDIA, READ)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey(ADMIN_MEDIA_LIBRARY, clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const parsed = parseFilters(request)
   if (!parsed.success) {
      return NextResponse.json(
         { message: INVALID_MEDIA_QUERY_2 },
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
            { message: INVALID_MEDIA_QUERY_2 },
            { status: 400 }
         )
      }
      return NextResponse.json(await listAssets({ ...parsed.data, source }), {
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      console.error(ADMIN_MEDIA_GET_2, error)
      return NextResponse.json(
         { message: MEDIA_LIBRARY_UNAVAILABLE_2 },
         { status: 500 }
      )
   }
}
