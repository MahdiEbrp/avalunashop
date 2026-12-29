import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { StoryForm } from '../components/story-form'

export const dynamic = 'force-dynamic'

export default async function NewStoryPage() {
   await requireAdminPagePermission('stories')
   const t = await getTranslations(MESSAGE_NAMESPACE.adminStories)

   return (
      <div className="flex-col">
         <div className="flex-1 space-y-5 pb-12">
            <AdminPageHeader
               title={t('newStory')}
               backHref="/admin/stories"
               backLabel={t('backToList')}
            />
            <StoryForm initialData={null} />
         </div>
      </div>
   )
}
