/**
 * Banner placement, scheduling and artwork guidance — shared by the admin
 * wizard, the API and the storefront so all three agree on where a banner
 * renders and when.
 */

export const BANNER_PLACEMENTS = ['HERO', 'PROMO', 'CATEGORY'] as const
export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number]

export function isBannerPlacement(value: unknown): value is BannerPlacement {
   return (
      typeof value === 'string' &&
      (BANNER_PLACEMENTS as readonly string[]).includes(value)
   )
}

/** Prisma where fragment: active and inside its display window right now. */
export function bannerLiveWhere(now: Date = new Date()) {
   return {
      isActive: true,
      AND: [
         { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
         { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
   }
}

export type BannerScheduleState = 'live' | 'scheduled' | 'ended' | 'inactive'

export function bannerScheduleState(
   banner: {
      isActive: boolean
      startsAt?: Date | string | null
      endsAt?: Date | string | null
   },
   now: Date = new Date()
): BannerScheduleState {
   if (!banner.isActive) return 'inactive'
   const starts = banner.startsAt ? new Date(banner.startsAt) : null
   const ends = banner.endsAt ? new Date(banner.endsAt) : null
   if (starts && starts > now) return 'scheduled'
   if (ends && ends <= now) return 'ended'
   return 'live'
}

export interface BannerArtworkSpec {
   /** Recommended pixel size shown to the operator. */
   width: number
   height: number
   /** width / height the storefront crop expects. */
   ratio: number
}

/**
 * Recommended artwork per placement. The hero renders aspect-video on
 * phones, 21/9 from `sm` and 24/9 on `lg`, so one wide master (8:3) crops
 * acceptably everywhere; the mobile override is the 16:9 phone crop. Promo
 * tiles are 16:10; category banners reuse the hero's wide crop.
 */
export const BANNER_ARTWORK: Record<
   BannerPlacement,
   { desktop: BannerArtworkSpec; mobile: BannerArtworkSpec }
> = {
   HERO: {
      desktop: { width: 1920, height: 720, ratio: 1920 / 720 },
      mobile: { width: 1200, height: 675, ratio: 1200 / 675 },
   },
   PROMO: {
      desktop: { width: 1600, height: 1000, ratio: 1600 / 1000 },
      mobile: { width: 1200, height: 750, ratio: 1200 / 750 },
   },
   CATEGORY: {
      desktop: { width: 1920, height: 720, ratio: 1920 / 720 },
      mobile: { width: 1200, height: 675, ratio: 1200 / 675 },
   },
}

/**
 * Whether an uploaded image's aspect ratio is far enough from the crop the
 * storefront applies that the operator should be warned (not blocked — a
 * deliberate crop is theirs to make). ±25% relative deviation.
 */
export function bannerRatioOff(
   naturalWidth: number,
   naturalHeight: number,
   spec: BannerArtworkSpec
): boolean {
   if (naturalWidth <= 0 || naturalHeight <= 0) return false
   const ratio = naturalWidth / naturalHeight
   return Math.abs(ratio - spec.ratio) / spec.ratio > 0.25
}
