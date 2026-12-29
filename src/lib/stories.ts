/**
 * Home stories — scheduling shared by the admin panel, the API and the
 * storefront so all three agree on when a story is showing. Mirrors the
 * banner window in `src/lib/banners.ts`: active and inside
 * [startsAt, endsAt), with either bound optional.
 */

/** The story fields the storefront ring and viewer render. */
export interface PublicStory {
   id: string
   caption: string
   image: string
   linkUrl: string | null
   linkLabel: string | null
}

/** Prisma where fragment: active and inside its display window right now. */
export function storyLiveWhere(now: Date = new Date()) {
   return {
      isActive: true,
      AND: [
         { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
         { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
   }
}

export type StoryScheduleState = 'live' | 'scheduled' | 'ended' | 'inactive'

export function storyScheduleState(
   story: {
      isActive: boolean
      startsAt?: Date | string | null
      endsAt?: Date | string | null
   },
   now: Date = new Date()
): StoryScheduleState {
   if (!story.isActive) return 'inactive'
   const starts = story.startsAt ? new Date(story.startsAt) : null
   const ends = story.endsAt ? new Date(story.endsAt) : null
   if (starts && starts > now) return 'scheduled'
   if (ends && ends <= now) return 'ended'
   return 'live'
}
