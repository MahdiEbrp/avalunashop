import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { ensureBlogAuthorForActor } from '@/lib/admin/blog-author'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { BlogEditor } from '../blog-editor'

const SORT_ASCENDING = 'asc' as const
const BLOGS_SECTION = 'blogs' as const

export const dynamic = 'force-dynamic'

export default async function EditBlogPage({
   params,
}: Readonly<{ params: Promise<{ slug: string }> }>) {
   /* In-page guard plus author bootstrap, as on the new-post page: the
      actor's own author row must exist before the dropdown list is read,
      so they can take over the byline of a post they are editing. */
   const actor = await requireAdminPagePermission(BLOGS_SECTION)
   await ensureBlogAuthorForActor(actor.id)
   const [{ slug }, t] = await Promise.all([
      params,
      getTranslations(MESSAGE_NAMESPACE.adminBlogs),
   ])
   const [post, authors] = await Promise.all([
      prisma.blog.findUnique({ where: { slug } }),
      prisma.author.findMany({
         select: { id: true, name: true, email: true },
         orderBy: [{ name: SORT_ASCENDING }, { email: SORT_ASCENDING }],
      }),
   ])
   if (!post) notFound()
   return (
      <main className="space-y-4">
         <AdminPageHeader title={t('edit')} description={post.title} />
         <BlogEditor
            initial={{
               slug: post.slug,
               title: post.title,
               image: post.image ?? '',
               description: post.description ?? '',
               content: post.content ?? '',
               categories: post.categories,
               keywords: post.keywords,
               authorId: post.authorId,
               isPublished: post.isPublished,
               publishedAt: post.publishedAt?.toISOString() ?? null,
            }}
            authors={authors}
         />
      </main>
   )
}
