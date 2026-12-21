import { MESSAGE_NAMESPACE, PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { blogPublicationLabel } from '@/lib/admin/blog-schema'
import { buildBlogWhere, parseBlogsQuery } from '@/lib/admin/blogs'
import prisma from '@/lib/prisma'
import { BookOpenIcon, SearchXIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export default async function BlogsAdminPage({
   searchParams,
}: Readonly<{ searchParams?: Promise<{ page?: string; q?: string }> }>) {
   const params = (await searchParams) ?? {}
   const requestedPage = Number(params.page ?? 1)
   const page =
      Number.isSafeInteger(requestedPage) && requestedPage > 0
         ? requestedPage
         : 1
   const query = parseBlogsQuery(params)
   const where = buildBlogWhere(query)
   const [t, total, posts] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminBlogs),
      prisma.blog.count({ where }),
      prisma.blog.findMany({
         where,
         include: { author: { select: { name: true } } },
         orderBy: [{ updatedAt: 'desc' }, { slug: 'asc' }],
         skip: (page - 1) * 25,
         take: 25,
      }),
   ])
   const pages = Math.max(1, Math.ceil(total / 25))
   const now = new Date()
   return (
      <main className="space-y-5 py-5 sm:py-6">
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
                     formats={['xlsx', 'csv-semicolon', 'csv']}
                     params={{ q: query }}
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
         {posts.length > 0 ? (
            <div className="space-y-2">
               <div className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
                  <table className="w-full text-start text-sm">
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
                        {posts.map((post) => (
                           <tr
                              key={post.slug}
                              className="border-b border-border last:border-0"
                           >
                              <td className="p-3">
                                 <Link
                                    className="font-semibold hover:underline"
                                    href={`/admin/blogs/${encodeURIComponent(post.slug)}`}
                                 >
                                    {post.title}
                                 </Link>
                                 <div className="text-xs text-muted-foreground">
                                    /{post.slug}
                                 </div>
                              </td>
                              <td className="p-3">{post.author.name ?? '—'}</td>
                              <td className="p-3">
                                 {t(
                                    blogPublicationLabel(
                                       post.isPublished,
                                       post.publishedAt,
                                       now
                                    )
                                 )}
                              </td>
                              <td className="p-3">
                                 {new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE).format(
                                    post.createdAt
                                 )}
                              </td>
                              <td className="p-3">
                                 <Link
                                    className="text-primary underline-offset-4 hover:underline"
                                    href={`/admin/blogs/${encodeURIComponent(post.slug)}`}
                                 >
                                    {t('edit')}
                                 </Link>
                              </td>
                           </tr>
                        ))}
                     </tbody>
                  </table>
               </div>
               <ul className="grid gap-2 md:hidden">
                  {posts.map((post) => (
                     <li
                        key={post.slug}
                        className="rounded-lg border border-border bg-card p-3"
                     >
                        <Link
                           className="block break-words font-semibold hover:underline"
                           href={`/admin/blogs/${encodeURIComponent(post.slug)}`}
                        >
                           {post.title}
                        </Link>
                        <p className="mt-1 break-all text-xs text-muted-foreground">
                           /{post.slug}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted-foreground">
                           <span>{post.author.name ?? '—'}</span>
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
                              {new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE).format(
                                 post.createdAt
                              )}
                           </time>
                        </div>
                        <Button
                           asChild
                           size="sm"
                           variant="ghost"
                           className="mt-2 min-h-11"
                        >
                           <Link
                              href={`/admin/blogs/${encodeURIComponent(post.slug)}`}
                           >
                              {t('edit')}
                           </Link>
                        </Button>
                     </li>
                  ))}
               </ul>
            </div>
         ) : (
            <AdminEmptyState
               icon={query ? SearchXIcon : BookOpenIcon}
               title={query ? t('emptyFiltered') : t('empty')}
               variant={query ? 'no-results' : 'no-data'}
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
            className="flex items-center justify-between"
         >
            <span className="text-sm text-muted-foreground">
               {page} / {pages}
            </span>
            <div className="flex gap-2">
               {page > 1 ? (
                  <Button asChild variant="outline">
                     <Link
                        href={`/admin/blogs?page=${page - 1}&q=${encodeURIComponent(query)}`}
                     >
                        قبلی
                     </Link>
                  </Button>
               ) : null}
               {page < pages ? (
                  <Button asChild variant="outline">
                     <Link
                        href={`/admin/blogs?page=${page + 1}&q=${encodeURIComponent(query)}`}
                     >
                        بعدی
                     </Link>
                  </Button>
               ) : null}
            </div>
         </nav>
      </main>
   )
}
