import type { Prisma } from '@/generated/prisma/client'
import { createExportRoute } from '@/lib/admin/export'
import { findMediaUsageForAssets } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const BLOB = 'blob' as const
const CLOUDINARY = 'cloudinary' as const
const VALUE_0 = '0' as const
const VALUE_1 = '1' as const
const NEWEST = 'newest' as const
const OLDEST = 'oldest' as const
const LARGEST = 'largest' as const
const SMALLEST = 'smallest' as const
const NAME = 'name' as const
const HTTP_OK_STATUS = 200
const PRODUCT = 'product' as const
const BRAND = 'brand' as const
const CATEGORY = 'category' as const
const BANNER = 'banner' as const
const BLOG = 'blog' as const
const CONTENT = 'content' as const
const OTHER = 'other' as const
const MIN_BYTES_Z_COERCE_NUMBER_100000000 = 100_000_000
const BLOB_2 = 'Blob' as const
const CLOUDINARY_2 = 'Cloudinary' as const
const INSENSITIVE = 'insensitive' as const
const SORT_ASCENDING = 'asc' as const
const SORT_DESCENDING = 'desc' as const
const IF_TOTAL_THROW_NEW_ERROR__10000 = 10_000
const MEDIA_EXPORT_UNUSED_SET_TOO_LARGE_2 =
   'MEDIA_EXPORT_UNUSED_SET_TOO_LARGE' as const
const MEDIA = 'media' as const
const MEDIA_EXPORT = 'media-export' as const
const MEDIA_LIBRARY = 'media-library' as const
const TEXT = 'text' as const
const NUMBER = 'number' as const
const DATE = 'date' as const
const INVALID_MEDIA_QUERY_2 = 'INVALID_MEDIA_QUERY' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_media_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
const schema = z.object({
   source: z.enum([BLOB, CLOUDINARY]).optional(),
   provider: z.enum([BLOB, CLOUDINARY]).optional(),
   unused: z.enum([VALUE_0, VALUE_1]).optional(),
   usage: z.enum(['used', 'unused']).optional(),
   type: z.enum(['image', 'video', 'other']).optional(),
   deleted: z.enum(['exclude', 'include', 'only']).optional(),
   sort: z.enum([NEWEST, OLDEST, LARGEST, SMALLEST, NAME]).optional(),
   q: z.string().trim().max(HTTP_OK_STATUS).optional(),
   folder: z
      .enum([PRODUCT, BRAND, CATEGORY, BANNER, BLOG, CONTENT, OTHER])
      .optional(),
   from: z.iso.datetime().optional(),
   to: z.iso.datetime().optional(),
   minBytes: z.coerce
      .number()
      .int()
      .min(0)
      .max(MIN_BYTES_Z_COERCE_NUMBER_100000000)
      .optional(),
})
type Filters = z.infer<typeof schema>
type Row = Prisma.MediaAssetGetPayload<{
   select: {
      id: true
      provider: true
      name: true
      alt: true
      folder: true
      url: true
      pathname: true
      mime: true
      bytes: true
      width: true
      height: true
      createdAt: true
   }
}>
const fields = {
   id: true,
   provider: true,
   name: true,
   alt: true,
   folder: true,
   url: true,
   pathname: true,
   mime: true,
   bytes: true,
   width: true,
   height: true,
   createdAt: true,
} as const
function deletedFilter(filters: Filters): Prisma.MediaAssetWhereInput {
   if (filters.deleted === 'only') return { deletedAt: { not: null } }
   if (filters.deleted === 'include') return {}
   return { deletedAt: null }
}
function mimeFilter(filters: Filters): Prisma.MediaAssetWhereInput {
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
   return {}
}
function where(filters: Filters): Prisma.MediaAssetWhereInput {
   const provider = filters.source ?? filters.provider
   return {
      ...deletedFilter(filters),
      ...mimeFilter(filters),
      ...(provider
         ? { provider: provider === BLOB ? BLOB_2 : CLOUDINARY_2 }
         : {}),
      ...(filters.folder ? { folder: filters.folder } : {}),
      ...(filters.q
         ? {
              OR: [
                 { name: { contains: filters.q, mode: INSENSITIVE } },
                 { alt: { contains: filters.q, mode: INSENSITIVE } },
                 { url: { contains: filters.q, mode: INSENSITIVE } },
                 { pathname: { contains: filters.q, mode: INSENSITIVE } },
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
function orderBy(sort: Filters['sort']) {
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
interface Query {
   filters: Filters
   usageRows?: Promise<Row[]>
}
const parse = (params: Record<string, string>): Query => {
   const filters = schema.parse(params)
   const wanted =
      filters.usage ?? (filters.unused === VALUE_1 ? 'unused' : undefined)
   return {
      filters,
      usageRows: wanted ? usageMedia(filters, wanted) : undefined,
   }
}
async function usageMedia(
   filters: Filters,
   wanted: 'used' | 'unused'
): Promise<Row[]> {
   const total = await prisma.mediaAsset.count({ where: where(filters) })
   if (total > IF_TOTAL_THROW_NEW_ERROR__10000)
      throw new Error(MEDIA_EXPORT_UNUSED_SET_TOO_LARGE_2)
   const assets = await prisma.mediaAsset.findMany({
      where: where(filters),
      orderBy: orderBy(filters.sort),
      select: fields,
      take: 10_000,
   })
   const usage = await findMediaUsageForAssets(assets)
   return assets.filter((asset) => {
      const used = (usage.get(asset.id)?.length ?? 0) > 0
      return wanted === 'used' ? used : !used
   })
}
const handler = createExportRoute<Query, Row>({
   section: MEDIA,
   rateKey: MEDIA_EXPORT,
   filenameBase: MEDIA_LIBRARY,
   sheetName: runtimeT('sheetNameLine137'),
   parse,
   count: async ({ filters, usageRows }) => {
      if (usageRows) {
         const rows = await usageRows
         return rows.length
      }
      return prisma.mediaAsset.count({ where: where(filters) })
   },
   fetch: async ({ filters, usageRows }, take) => {
      if (usageRows) {
         const rows = await usageRows
         return rows.slice(0, take)
      }
      return prisma.mediaAsset.findMany({
         where: where(filters),
         orderBy: orderBy(filters.sort),
         select: fields,
         take,
      })
   },
   columns: [
      { header: runtimeT('headerLine159'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine160'),
         value: (row) => row.provider,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine161'),
         value: (row) => row.name,
         kind: TEXT,
      },
      { header: runtimeT('headerLine162'), value: (row) => row.alt },
      { header: runtimeT('headerLine163'), value: (row) => row.folder },
      {
         header: runtimeT('headerLine164'),
         value: (row) => row.url,
         kind: TEXT,
      },
      { header: runtimeT('headerLine165'), value: (row) => row.mime },
      {
         header: runtimeT('headerLine166'),
         value: (row) => row.bytes,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine167'),
         value: (row) => row.width,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine168'),
         value: (row) => row.height,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine170'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
   ],
})
export async function GET(req: Request): Promise<Response> {
   const parsed = schema.safeParse(
      Object.fromEntries(new URL(req.url).searchParams)
   )
   if (!parsed.success)
      return NextResponse.json(
         { message: INVALID_MEDIA_QUERY_2 },
         { status: 400 }
      )
   return handler(req)
}
