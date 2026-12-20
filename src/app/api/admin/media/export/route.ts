import type { Prisma } from '@/generated/prisma/client'
import { createExportRoute } from '@/lib/admin/export'
import { findMediaUsageForAssets } from '@/lib/media-usage'
import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'
import { z } from 'zod'

export const runtime = 'nodejs'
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
function where(filters: Filters): Prisma.MediaAssetWhereInput {
   const provider = filters.source ?? filters.provider
   return {
      deletedAt: null,
      ...(provider
         ? { provider: provider === 'blob' ? 'Blob' : 'Cloudinary' }
         : {}),
      ...(filters.folder ? { folder: filters.folder } : {}),
      ...(filters.q
         ? {
              OR: [
                 { name: { contains: filters.q, mode: 'insensitive' } },
                 { alt: { contains: filters.q, mode: 'insensitive' } },
                 { url: { contains: filters.q, mode: 'insensitive' } },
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
interface Query {
   filters: Filters
   unusedRows?: Promise<Row[]>
}
const parse = (params: Record<string, string>): Query => {
   const filters = schema.parse(params)
   return {
      filters,
      unusedRows: filters.unused === '1' ? unusedMedia(filters) : undefined,
   }
}
async function unusedMedia(filters: Filters): Promise<Row[]> {
   const total = await prisma.mediaAsset.count({ where: where(filters) })
   if (total > 10_000) throw new Error('MEDIA_EXPORT_UNUSED_SET_TOO_LARGE')
   const assets = await prisma.mediaAsset.findMany({
      where: where(filters),
      orderBy: orderBy(filters.sort),
      select: fields,
      take: 10_000,
   })
   const usage = await findMediaUsageForAssets(assets)
   return assets.filter((asset) => (usage.get(asset.id)?.length ?? 0) === 0)
}
const handler = createExportRoute<Query, Row>({
   section: 'media',
   rateKey: 'media-export',
   filenameBase: 'media-library',
   sheetName: 'رسانه‌ها',
   parse,
   count: async ({ filters, unusedRows }) => {
      if (unusedRows) {
         const rows = await unusedRows
         return rows.length
      }
      return prisma.mediaAsset.count({ where: where(filters) })
   },
   fetch: async ({ filters, unusedRows }, take) => {
      if (unusedRows) {
         const rows = await unusedRows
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
      { header: 'شناسه', value: (row) => row.id, kind: 'text' },
      { header: 'ارائه‌دهنده', value: (row) => row.provider, kind: 'text' },
      { header: 'نام', value: (row) => row.name, kind: 'text' },
      { header: 'متن جایگزین', value: (row) => row.alt },
      { header: 'پوشه', value: (row) => row.folder },
      { header: 'نشانی', value: (row) => row.url, kind: 'text' },
      { header: 'نوع فایل', value: (row) => row.mime },
      { header: 'حجم (بایت)', value: (row) => row.bytes, kind: 'number' },
      { header: 'عرض (پیکسل)', value: (row) => row.width, kind: 'number' },
      { header: 'ارتفاع (پیکسل)', value: (row) => row.height, kind: 'number' },
      {
         header: 'تاریخ بارگذاری (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
   ],
})
export async function GET(req: Request): Promise<Response> {
   const parsed = schema.safeParse(
      Object.fromEntries(new URL(req.url).searchParams)
   )
   if (!parsed.success)
      return NextResponse.json(
         { message: 'INVALID_MEDIA_QUERY' },
         { status: 400 }
      )
   return handler(req)
}
