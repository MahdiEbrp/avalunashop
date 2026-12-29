import { storyLiveWhere, storyScheduleState } from '@/lib/stories'

describe('story scheduling', () => {
   it('live where requires active and inside the window', () => {
      const now = new Date('2026-12-29T12:00:00Z')
      expect(storyLiveWhere(now)).toEqual({
         isActive: true,
         AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
         ],
      })
   })

   it('classifies schedule states', () => {
      const now = new Date('2026-12-29T12:00:00Z')
      expect(storyScheduleState({ isActive: true }, now)).toBe('live')
      expect(
         storyScheduleState(
            {
               isActive: true,
               startsAt: '2026-12-29T12:00:00Z',
               endsAt: '2026-12-30T12:00:00Z',
            },
            now
         )
      ).toBe('live')
      expect(
         storyScheduleState(
            { isActive: true, startsAt: '2026-12-30T00:00:00Z' },
            now
         )
      ).toBe('scheduled')
      expect(
         storyScheduleState(
            { isActive: true, endsAt: '2026-12-29T12:00:00Z' },
            now
         )
      ).toBe('ended')
      expect(
         storyScheduleState(
            { isActive: false, startsAt: '2026-12-30T00:00:00Z' },
            now
         )
      ).toBe('inactive')
   })
})
