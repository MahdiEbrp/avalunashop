import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { BlogEditor } from '../blog-editor'

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function NewBlogPage() {
   const [t, authors] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminBlogs),
      prisma.author.findMany({
         select: { id: true, name: true, email: true },
         orderBy: [{ name: SORT_ASCENDING }, { email: SORT_ASCENDING }],
      }),
   ])
   return (
      <main className="space-y-4">
         <AdminPageHeader title={t('newPost')} description={t('description')} />
         <BlogEditor initial={null} authors={authors} />
      </main>
   )
}
