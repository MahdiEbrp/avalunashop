import { autoSyncMediaProviders } from '@/lib/media-auto-sync'
import {
   type MediaProviderId,
   configuredMediaProviders,
} from '@/lib/media-provider'
import { type MediaUsage, findMediaUsageForAssets } from '@/lib/media-usage'
import { hasPermission } from '@/lib/permissions'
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

const PAGE_SIZE = 48
/* Usage is resolved from referencing rows, not a column, so a used/unused
   filter has to scan past the page boundary instead of filtering the page
   it already fetched (which returned short or empty pages while matching
   files sat on later pages). The scan is bounded per request; the cursor
   resumes where it stopped. */
const USAGE_SCAN_BATCH = 200
const USAGE_SCAN_LIMIT = 2000

const querySchema = z.object({
   /* `all` is the explorer default: every indexed file, whichever store
      holds it. A single source remains for the picker and for filtering. */
   source: z.enum(['all', 'blob', 'cloudinary']).optional(),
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
   type: z.enum(['all', 'image', 'video', 'other']).optional(),
   usage: z.enum(['all', 'used', 'unused']).optional(),
   unused: z.enum(['0', '1']).optional(),
   deleted: z.enum(['exclude', 'include', 'only']).optional(),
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

function providerId(source: 'blob' | 'cloudinary'): MediaProviderId {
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
      type: params.get('type') ?? undefined,
      usage: params.get('usage') ?? undefined,
      unused: params.get('unused') ?? undefined,
      deleted: params.get('deleted') ?? undefined,
      from: params.get('from') ?? undefined,
      to: params.get('to') ?? undefined,
      minBytes: params.get('minBytes') ?? undefined,
      includeVideos: params.get('includeVideos') ?? undefined,
      sort: params.get('sort') ?? undefined,
      cursor: params.get('cursor') ?? undefined,
   })
}

function mimeFilter(filters: MediaFilters) {
   if (filters.type === 'image') return { mime: { startsWith: 'image/' } }
   if (filters.type === 'video') return { mime: { startsWith: 'video/' } }
   if (filters.type === 'other') {
      return {
         NOT: [
            { mime: { startsWith: 'image/' } },
            { mime: { startsWith: 'video/' } },
         ],
      }
   }
   if (filters.type === 'all' || filters.includeVideos === '1') return {}
   /* Legacy picker behaviour: a bare single-source list is images only. */
   return { mime: { startsWith: 'image/' } }
}

function deletedFilter(filters: MediaFilters) {
   if (filters.deleted === 'only') return { deletedAt: { not: null } }
   if (filters.deleted === 'include') return {}
   return { deletedAt: null }
}

function whereFor(filters: MediaFilters) {
   return {
      ...deletedFilter(filters),
      ...(filters.source && filters.source !== 'all'
         ? { provider: providerId(filters.source) }
         : {}),
      ...mimeFilter(filters),
      ...(filters.folder ? { folder: filters.folder } : {}),
      ...(filters.q
         ? {
              OR: [
                 {
                    name: { contains: filters.q, mode: 'insensitive' as const },
                 },
                 { alt: { contains: filters.q, mode: 'insensitive' as const } },
                 { url: { contains: filters.q, mode: 'insensitive' as const } },
                 {
                    pathname: {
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
   }
}

type UsageWanted = 'used' | 'unused' | null

function usageFilter(filters: MediaFilters): UsageWanted {
   if (filters.usage === 'used' || filters.usage === 'unused')
      return filters.usage
   if (filters.unused === '1') return 'unused'
   return null
}

type MediaRow = Awaited<ReturnType<typeof prisma.mediaAsset.findMany>>[number]

function matchesUsage(
   asset: MediaRow,
   usageById: Map<string, MediaUsage[]>,
   wanted: UsageWanted
) {
   if (!wanted) return true
   const used = (usageById.get(asset.id)?.length ?? 0) > 0
   return wanted === 'used' ? used : !used
}

async function collectPage(
   filters: MediaFilters,
   where: ReturnType<typeof whereFor>,
   wanted: UsageWanted
) {
   const collected: MediaRow[] = []
   const usageById = new Map<string, MediaUsage[]>()
   let cursor = filters.cursor
   let lastScannedId: string | null = null
   let scanned = 0
   let hasMore = false

   for (;;) {
      const take = wanted ? USAGE_SCAN_BATCH : PAGE_SIZE + 1
      const rows = await prisma.mediaAsset.findMany({
         where,
         orderBy: orderBy(filters.sort),
         take,
         ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      })
      scanned += rows.length
      lastScannedId = rows.at(-1)?.id ?? lastScannedId
      const batchUsage = await findMediaUsageForAssets(rows)
      for (const [id, usage] of batchUsage) usageById.set(id, usage)
      collected.push(
         ...rows.filter((asset) => matchesUsage(asset, batchUsage, wanted))
      )

      if (collected.length > PAGE_SIZE || scanned >= USAGE_SCAN_LIMIT) {
         hasMore = collected.length > PAGE_SIZE || rows.length === take
         break
      }
      if (rows.length < take || !wanted) break
      cursor = rows.at(-1)?.id
      if (!cursor) break
   }

   return pageResult(
      collected,
      usageById,
      hasMore,
      lastScannedId,
      Boolean(filters.cursor)
   )
}

function pageResult(
   collected: MediaRow[],
   usageById: Map<string, MediaUsage[]>,
   hasMore: boolean,
   lastScannedId: string | null,
   resumed: boolean
) {
   const page = collected.slice(0, PAGE_SIZE)
   /* Two resume points, and mixing them up repeats rows: when the page
         filled with matches to spare, resume after the last row shown so the
         spare matches are re-collected; when the scan budget ran out before
         the page filled, resume after the last row *scanned* — resuming after
         the last shown match would re-scan (and re-show) everything between
         it and the scan frontier. */
   let nextCursor: string | null = null
   if (hasMore) {
      nextCursor =
         collected.length > PAGE_SIZE
            ? (page.at(-1)?.id ?? lastScannedId)
            : lastScannedId
   }
   /* Exact matching total only for a from-the-start scan that reached the
         end; a resumed page cannot know what earlier pages collected, and a
         full page found early cannot know how many more match beyond it. */
   const matchingTotal = hasMore || resumed ? null : collected.length
   return { page, usageById, nextCursor, matchingTotal }
}

async function listAssets(filters: MediaFilters) {
   const where = whereFor(filters)
   const wanted = usageFilter(filters)
   const [dbTotal, sources, { page, usageById, nextCursor, matchingTotal }] =
      await Promise.all([
         prisma.mediaAsset.count({ where }),
         configuredMediaProviders(),
         collectPage(filters, where, wanted),
      ])

   return {
      source: filters.source ?? 'all',
      sources: sources.map((provider) => provider.toLowerCase()),
      total: wanted ? matchingTotal : dbTotal,
      assets: page.map((asset) => ({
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
         deletedAt: asset.deletedAt?.toISOString() ?? null,
         usage: usageById.get(asset.id) ?? [],
         usageCount: usageById.get(asset.id)?.length ?? 0,
      })),
      nextCursor,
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
      /* A bare request is the picker's source probe. The explorer always
         sends explicit filters (`source=all`), so indexed files stay
         visible even when no provider is currently configured. */
      if (new URL(request.url).search === '') {
         const providers = await configuredMediaProviders()
         return NextResponse.json(
            { sources: providers.map((provider) => provider.toLowerCase()) },
            { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
         )
      }
      /* Reconcile provider files into the index before listing, so the
         explorer shows every file without a manual sync press. Throttled
         and failure-tolerant inside `autoSyncMediaProviders`; gated on
         write (the manual sync's permission) because it writes rows, and
         skipped mid-pagination so a page cannot shift under its cursor. */
      const autoSync =
         !parsed.data.cursor && hasPermission(actor.roles, 'media', 'write')
            ? await autoSyncMediaProviders(actor.id)
            : null
      return NextResponse.json(
         { ...(await listAssets(parsed.data)), autoSync },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error('[ADMIN_MEDIA_GET]', error)
      return NextResponse.json(
         { message: 'MEDIA_LIBRARY_UNAVAILABLE' },
         { status: 500 }
      )
   }
}
