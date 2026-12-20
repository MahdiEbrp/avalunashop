import { buildBlogWhere, parseBlogsQuery } from '@/lib/admin/blogs'
import { createExportRoute } from '@/lib/admin/export'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'
interface Row {
   slug: string
   title: string
   isPublished: boolean
   createdAt: Date
   publishedAt: Date | null
   author: { name: string | null }
}
const parse = (params: Record<string, string>) => parseBlogsQuery(params)
export const GET = createExportRoute<string, Row>({
   section: 'blogs',
   rateKey: 'blogs-export',
   filenameBase: 'blogs',
   sheetName: 'مقاله‌ها',
   parse,
   count: (query) => prisma.blog.count({ where: buildBlogWhere(query) }),
   fetch: (query, take) =>
      prisma.blog.findMany({
         where: buildBlogWhere(query),
         select: {
            slug: true,
            title: true,
            isPublished: true,
            createdAt: true,
            publishedAt: true,
            author: { select: { name: true } },
         },
         orderBy: [{ updatedAt: 'desc' }, { slug: 'asc' }],
         take,
      }),
   columns: [
      { header: 'نشانی', value: (row) => row.slug, kind: 'text' },
      { header: 'عنوان', value: (row) => row.title, kind: 'text' },
      { header: 'نویسنده', value: (row) => row.author.name },
      {
         header: 'وضعیت',
         value: (row) => (row.isPublished ? 'منتشرشده' : 'پیش‌نویس'),
      },
      {
         header: 'تاریخ ایجاد (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
      {
         header: 'تاریخ انتشار (شمسی)',
         value: (row) => row.publishedAt,
         kind: 'date',
      },
   ],
})
