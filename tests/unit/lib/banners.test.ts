import {
   BANNER_ARTWORK,
   bannerLiveWhere,
   bannerRatioOff,
   bannerScheduleState,
   isBannerPlacement,
} from '@/lib/banners'

describe('banner placement and scheduling', () => {
   it('accepts only known placements', () => {
      expect(isBannerPlacement('HERO')).toBe(true)
      expect(isBannerPlacement('PROMO')).toBe(true)
      expect(isBannerPlacement('CATEGORY')).toBe(true)
      expect(isBannerPlacement('SIDEBAR')).toBe(false)
      expect(isBannerPlacement(null)).toBe(false)
   })

   it('live where requires active and inside the window', () => {
      const now = new Date('2026-12-26T12:00:00Z')
      expect(bannerLiveWhere(now)).toEqual({
         isActive: true,
         AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
         ],
      })
   })

   it('classifies schedule states', () => {
      const now = new Date('2026-12-26T12:00:00Z')
      expect(bannerScheduleState({ isActive: true }, now)).toBe('live')
      expect(
         bannerScheduleState(
            { isActive: true, startsAt: '2026-12-27T00:00:00Z' },
            now
         )
      ).toBe('scheduled')
      expect(
         bannerScheduleState(
            { isActive: true, endsAt: '2026-12-26T00:00:00Z' },
            now
         )
      ).toBe('ended')
      expect(bannerScheduleState({ isActive: false }, now)).toBe('inactive')
   })

   it('warns only when the artwork ratio is far from the crop', () => {
      const hero = BANNER_ARTWORK.HERO.desktop
      expect(bannerRatioOff(1920, 720, hero)).toBe(false)
      expect(bannerRatioOff(2048, 1152, hero)).toBe(true)
      expect(bannerRatioOff(0, 0, hero)).toBe(false)
      expect(bannerRatioOff(1600, 1000, BANNER_ARTWORK.PROMO.desktop)).toBe(
         false
      )
   })
})
