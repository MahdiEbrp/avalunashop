import {
   buildBlogWhere,
   parseBlogStatus,
   parseBlogsQuery,
} from '@/lib/admin/blogs'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const BLOGS = 'blogs' as const
const BLOGS_EXPORT = 'blogs-export' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const TEXT = 'text' as const
const DATE = 'date' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_blogs_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'
interface Row {
   slug: string
   title: string
   isPublished: boolean
   createdAt: Date
   publishedAt: Date | null
   author: { name: string | null }
}
const parse = (params: Record<string, string>) => ({
   q: parseBlogsQuery(params),
   status: parseBlogStatus(params),
})
export const GET = createExportRoute<ReturnType<typeof parse>, Row>({
   section: BLOGS,
   rateKey: BLOGS_EXPORT,
   filenameBase: BLOGS,
   sheetName: runtimeT('sheetNameLine19'),
   parse,
   count: (query) =>
      prisma.blog.count({ where: buildBlogWhere(query.q, query.status) }),
   fetch: (query, take) =>
      prisma.blog.findMany({
         where: buildBlogWhere(query.q, query.status),
         select: {
            slug: true,
            title: true,
            isPublished: true,
            createdAt: true,
            publishedAt: true,
            author: { select: { name: true } },
         },
         orderBy: [{ updatedAt: SORT_DESCENDING }, { slug: SORT_ASCENDING }],
         take,
      }),
   columns: [
      {
         header: runtimeT('headerLine37'),
         value: (row) => row.slug,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine38'),
         value: (row) => row.title,
         kind: TEXT,
      },
      { header: runtimeT('headerLine39'), value: (row) => row.author.name },
      {
         header: runtimeT('headerLine41'),
         value: (row) =>
            row.isPublished
               ? runtimeT('messageLine42')
               : runtimeT('messageLine42_2'),
      },
      {
         header: runtimeT('headerLine45'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
      {
         header: runtimeT('headerLine50'),
         value: (row) => row.publishedAt,
         kind: DATE,
      },
   ],
})
