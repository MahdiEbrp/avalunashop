import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { BlogEditor } from '../blog-editor'

export const dynamic = 'force-dynamic'

export default async function EditBlogPage({
   params,
}: Readonly<{ params: Promise<{ slug: string }> }>) {
   const [{ slug }, t] = await Promise.all([
      params,
      getTranslations(MESSAGE_NAMESPACE.adminBlogs),
   ])
   const [post, authors] = await Promise.all([
      prisma.blog.findUnique({ where: { slug } }),
      prisma.author.findMany({
         select: { id: true, name: true, email: true },
         orderBy: [{ name: 'asc' }, { email: 'asc' }],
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
               image: post.image,
               description: post.description,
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
