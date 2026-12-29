import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { StoryForm } from '../components/story-form'

export const dynamic = 'force-dynamic'

const Page = async ({ params }: { params: Promise<{ storyId: string }> }) => {
   await requireAdminPagePermission('stories')
   const { storyId } = await params
   const t = await getTranslations(MESSAGE_NAMESPACE.adminStories)

   const story = await prisma.story.findUnique({ where: { id: storyId } })

   if (!story) notFound()

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <AdminPageHeader
               title={story.caption}
               backHref="/admin/stories"
               backLabel={t('backToList')}
            />
            <StoryForm initialData={story} />
         </div>
      </div>
   )
}

export default Page
