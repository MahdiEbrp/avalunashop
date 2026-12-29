import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { blogPublicationLabel } from '@/lib/admin/blog-schema'
import {
   buildBlogWhere,
   parseBlogStatus,
   parseBlogsQuery,
} from '@/lib/admin/blogs'
import {
   clampPage,
   parsePageParam,
   totalPagesFor,
} from '@/lib/admin/list-query'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import hardcodeMessages from '@/message/fa.json'
import { BookOpenIcon, SearchXIcon } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const SKIP_PAGE_25 = 25
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const STRING_FORMATS_XLSX_CSV_S = 'csv' as const
const EMPTY_VALUE_MARKER = '—' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_blogs_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const dynamic = 'force-dynamic'

export default async function BlogsAdminPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<{ page?: string; q?: string; status?: string }>
}>) {
   await requireAdminPagePermission('blogs')
   const params = (await searchParams) ?? {}
   const requestedPage = parsePageParam(params.page)
   const query = parseBlogsQuery(params)
   const status = parseBlogStatus(params)
   const where = buildBlogWhere(query, status)
   const [t, total] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminBlogs),
      prisma.blog.count({ where }),
   ])
   /* Clamp after counting so `?page=999` shows the last page, not a void. */
   const page = clampPage(requestedPage, total, SKIP_PAGE_25)
   const posts = await prisma.blog.findMany({
      where,
      include: { author: { select: { name: true } } },
      orderBy: [
         { updatedAt: SORT_DESCENDING },
         { slug: SORT_ASCENDING },
         { id: SORT_ASCENDING },
      ],
      skip: (page - 1) * SKIP_PAGE_25,
      take: 25,
   })
   const pages = totalPagesFor(total, SKIP_PAGE_25)
   const now = new Date()
   const statusSuffix = status ? `&status=${status}` : ''
   const formatAdminBlogsPageLine223 = () => {
      const formatted =
         `/admin/blogs?page=${page - 1}&q=${encodeURIComponent(query)}${statusSuffix}` as const
      return formatted
   }
   const formatAdminBlogsPageLine230 = () => {
      const formatted =
         `/admin/blogs?page=${page + 1}&q=${encodeURIComponent(query)}${statusSuffix}` as const
      return formatted
   }
   return (
      <main className="min-w-0 space-y-5 py-5 sm:py-6">
         <AdminPageHeader
            title={t('title')}
            description={t('description')}
            actions={
               <>
                  <ExportMenu
                     count={total}
                     endpoint="/api/admin/blogs/export"
                     filename="blogs.csv"
                     label={t('exportCsvCount', { count: String(total) })}
                     formats={[XLSX, CSV_SEMICOLON, STRING_FORMATS_XLSX_CSV_S]}
                     params={{ q: query, status }}
                  />
                  <Button asChild>
                     <Link href="/admin/blogs/new">{t('newPost')}</Link>
                  </Button>
               </>
            }
         />
         <form className="flex gap-2" action="/admin/blogs">
            <ControlInput
               className="h-10 min-w-0 flex-1 rounded-md border border-input bg-card px-3 text-sm"
               name="q"
               defaultValue={query}
               aria-label={t('search')}
               placeholder={t('search')}
            />
            <Button type="submit" variant="outline">
               {t('search')}
            </Button>
         </form>
         <nav className="flex flex-wrap gap-2" aria-label={t('status')}>
            {(
               [
                  [undefined, t('allStatuses')],
                  ['published', t('published')],
                  ['scheduled', t('scheduled')],
                  ['draft', t('draft')],
               ] as const
            ).map(([value, label]) => (
               <Link
                  key={value ?? 'all'}
                  href={`/admin/blogs?${new URLSearchParams({
                     ...(query ? { q: query } : {}),
                     ...(value ? { status: value } : {}),
                  })}`}
                  aria-current={status === value ? 'page' : undefined}
                  className={
                     status === value
                        ? 'rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground'
                        : 'rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-muted'
                  }
               >
                  {label}
               </Link>
            ))}
         </nav>
         {posts.length > 0 ? (
            <div className="space-y-2">
               <div className="hidden max-w-full min-w-0 overflow-x-auto rounded-xl border border-border bg-card md:block">
                  <table className="w-full min-w-160 text-start text-sm">
                     <thead className="border-b border-border text-muted-foreground">
                        <tr>
                           <th className="p-3">{t('titleLabel')}</th>
                           <th className="p-3">{t('authorLabel')}</th>
                           <th className="p-3">{t('status')}</th>
                           <th className="p-3">{t('createdAt')}</th>
                           <th className="p-3" />
                        </tr>
                     </thead>
                     <tbody>
                        {posts.map((post) => {
                           const formatAdminBlogsLine112 = () => {
                              const formatted =
                                 `/admin/blogs/${encodeURIComponent(post.slug)}` as const
                              return formatted
                           }
                           const formatAdminBlogsLine137 =
                              `/admin/blogs/${encodeURIComponent(post.slug)}` as const
                           return (
                              <tr
                                 key={post.slug}
                                 className="border-b border-border last:border-0"
                              >
                                 <td className="max-w-96 p-3">
                                    <Link
                                       className="font-semibold break-words hover:underline"
                                       href={formatAdminBlogsLine112()}
                                    >
                                       {post.title}
                                    </Link>
                                    <div
                                       className="truncate text-xs text-muted-foreground"
                                       dir="ltr"
                                    >
                                       {runtimeT('textLine99')}
                                       {post.slug}
                                    </div>
                                 </td>
                                 <td className="max-w-40 truncate p-3">
                                    {post.author.name ?? EMPTY_VALUE_MARKER}
                                 </td>
                                 <td className="p-3">
                                    {t(
                                       blogPublicationLabel(
                                          post.isPublished,
                                          post.publishedAt,
                                          now
                                       )
                                    )}
                                 </td>
                                 <td className="p-3 whitespace-nowrap tabular-nums">
                                    {new Intl.DateTimeFormat(
                                       PERSIAN_FORMAT_LOCALE,
                                       {
                                          timeZone: TEHRAN_TIME_ZONE,
                                       }
                                    ).format(post.createdAt)}
                                 </td>
                                 <td className="p-3">
                                    <Link
                                       className="text-primary whitespace-nowrap underline-offset-4 hover:underline"
                                       href={formatAdminBlogsLine137}
                                    >
                                       {t('edit')}
                                    </Link>
                                 </td>
                              </tr>
                           )
                        })}
                     </tbody>
                  </table>
               </div>
               <ul className="grid grid-cols-1 gap-2 md:hidden">
                  {posts.map((post) => {
                     const blogHref = `/admin/blogs/${encodeURIComponent(post.slug)}`
                     return (
                        <li
                           key={post.slug}
                           className="min-w-0 rounded-lg border border-border bg-card p-3"
                        >
                           <Link
                              className="block break-words font-semibold hover:underline"
                              href={blogHref}
                           >
                              {post.title}
                           </Link>
                           <p className="mt-1 break-all text-xs text-muted-foreground">
                              {runtimeT('textLine99')}
                              {post.slug}
                           </p>
                           <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                              <span>
                                 {post.author.name ?? EMPTY_VALUE_MARKER}
                              </span>
                              <span>
                                 {t(
                                    blogPublicationLabel(
                                       post.isPublished,
                                       post.publishedAt,
                                       now
                                    )
                                 )}
                              </span>
                              <time dateTime={post.createdAt.toISOString()}>
                                 {new Intl.DateTimeFormat(
                                    PERSIAN_FORMAT_LOCALE,
                                    {
                                       timeZone: TEHRAN_TIME_ZONE,
                                    }
                                 ).format(post.createdAt)}
                              </time>
                           </div>
                           <Button
                              asChild
                              size="sm"
                              variant="ghost"
                              className="mt-2 min-h-11"
                           >
                              <Link href={blogHref}>{t('edit')}</Link>
                           </Button>
                        </li>
                     )
                  })}
               </ul>
            </div>
         ) : (
            <AdminEmptyState
               icon={query ? SearchXIcon : BookOpenIcon}
               title={query ? t('emptyFiltered') : t('empty')}
               variant={query ? NO_RESULTS : NO_DATA}
               action={
                  query ? (
                     <Button asChild size="sm" variant="outline">
                        <Link href="/admin/blogs">{t('filterClear')}</Link>
                     </Button>
                  ) : (
                     <Button asChild size="sm">
                        <Link href="/admin/blogs/new">{t('newPost')}</Link>
                     </Button>
                  )
               }
            />
         )}
         <nav
            aria-label={t('title')}
            className="flex flex-wrap items-center justify-between gap-2"
         >
            <span className="text-sm text-muted-foreground">
               {page}
               {runtimeT('textLine202')}
               {pages}
            </span>
            <div className="flex gap-2">
               {page > 1 ? (
                  <Button asChild variant="outline">
                     <Link href={formatAdminBlogsPageLine223()}>
                        {runtimeT('textLine209')}
                     </Link>
                  </Button>
               ) : null}
               {page < pages ? (
                  <Button asChild variant="outline">
                     <Link href={formatAdminBlogsPageLine230()}>
                        {runtimeT('textLine218')}
                     </Link>
                  </Button>
               ) : null}
            </div>
         </nav>
      </main>
   )
}
