import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PlusIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { StoryList } from './components/story-list'

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function StoriesPage() {
   await requireAdminPagePermission('stories')
   const t = await getTranslations(MESSAGE_NAMESPACE.adminStories)
   const stories = await prisma.story.findMany({
      orderBy: [
         { sortOrder: SORT_ASCENDING },
         { createdAt: SORT_ASCENDING },
         { id: SORT_ASCENDING },
      ],
   })
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

   return (
      <div className="min-w-0 space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle', { count: nf.format(stories.length) })}
            description={t('pageDescription')}
            actions={
               <Button asChild>
                  <Link href="/admin/stories/new">
                     <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />
                     {t('newStory')}
                  </Link>
               </Button>
            }
         />
         <StoryList
            stories={stories.map((story) => ({
               id: story.id,
               caption: story.caption,
               image: story.image,
               linkUrl: story.linkUrl,
               linkLabel: story.linkLabel,
               sortOrder: story.sortOrder,
               isActive: story.isActive,
               startsAt: story.startsAt?.toISOString() ?? null,
               endsAt: story.endsAt?.toISOString() ?? null,
            }))}
         />
      </div>
   )
}
