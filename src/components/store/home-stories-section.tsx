import prisma from '@/lib/prisma'
import { storyLiveWhere } from '@/lib/stories'

import { HomeStories } from './home-stories'

const MAX_HOME_STORIES = 30

/**
 * Live home stories for the ring at the top of the homepage. Split into
 * its own async server component so the homepage can wrap it in Suspense:
 * the skeleton shows while this query runs instead of holding up the
 * whole page, and the section disappears entirely when nothing is live.
 */
export async function HomeStoriesSection() {
   const stories = await prisma.story.findMany({
      where: storyLiveWhere(),
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      take: MAX_HOME_STORIES,
      select: {
         id: true,
         caption: true,
         image: true,
         linkUrl: true,
         linkLabel: true,
      },
   })

   if (stories.length === 0) return null

   return <HomeStories stories={stories} />
}
