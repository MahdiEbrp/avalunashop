import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { ensureBlogAuthorForActor } from '@/lib/admin/blog-author'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { BlogEditor } from '../blog-editor'

const SORT_ASCENDING = 'asc' as const
const BLOGS_SECTION = 'blogs' as const

export const dynamic = 'force-dynamic'

export default async function NewBlogPage() {
   /* Guarded here, not only in the section layout: Next renders layout and
      page in parallel, and the author bootstrap below must happen after
      the permission check but before the author list is read — otherwise
      a fresh install renders the editor with an empty نویسنده dropdown
      and saving stays disabled forever. */
   const actor = await requireAdminPagePermission(BLOGS_SECTION)
   const ownAuthor = await ensureBlogAuthorForActor(actor.id)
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
         <BlogEditor
            initial={null}
            authors={authors}
            defaultAuthorId={ownAuthor?.id ?? null}
         />
      </main>
   )
}
