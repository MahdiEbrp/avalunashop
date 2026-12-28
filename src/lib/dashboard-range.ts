/**
 * Pure date-range logic for the admin dashboard («امروز / ۷ روز / ۳۰ روز /
 * بازه دلخواه»). All bucketing happens in Asia/Tehran time regardless of the
 * server timezone; the URL speaks ISO Gregorian (`yyyy-MM-dd`) while the
 * calendar UI and labels speak Jalali.
 */
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import {
   addTehranDays,
   parseTehranIsoDay,
   tehranDayStart,
   tehranIsoDate,
   tehranParts,
   tehranWallDate,
} from '@/lib/tehran-time'
import hardcodeMessages from '@/message/fa.json'
import { format, startOfDay } from 'date-fns-jalali'
import { faIR } from 'date-fns-jalali/locale'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const DEFAULT_WINDOW_START_OFFSET = -29
const PAIR_COUNT = 2
const TRIPLE_COUNT = 3
const HOUR = 'hour' as const
const D_MMMM = 'd MMMM' as const
const TODAY = 'today' as const
const VALUE_7D = '7d' as const
const VALUE_30D = '30d' as const
const CUSTOM = 'custom' as const
const CONST_DAYS_KEY_7 = 7
const CONST_DAYS_KEY_30 = 30
const STRING_RETURN_MAKE_RANGE_KEY_AD = 'day' as const
const EEEE_D_MMMM = 'EEEE d MMMM' as const
const MILLISECONDS_PER_HOUR = 3_600_000
const MILLISECONDS_PER_DAY = 86_400_000
const HOURS_PER_DAY = 24

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.lib_dashboard_range' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export type RangeKey = 'today' | '7d' | '30d' | 'custom'
export type BucketKind = 'hour' | 'day'

export interface DashboardBucket {
   start: Date
   end: Date
   label: string
}

export interface DashboardRange {
   key: RangeKey
   /** Inclusive window start (Tehran midnight). */
   from: Date
   /** Exclusive window end (Tehran midnight). */
   to: Date
   /** Same-length window immediately preceding `from`. */
   previousFrom: Date
   previousTo: Date
   /**
    * End of the previous window clipped to the portion of the current
    * window that has actually elapsed. KPI deltas compare against this so
    * a partial today is not measured against a complete yesterday; for a
    * fully elapsed (custom, past) window it equals `previousTo`.
    */
   previousComparableTo: Date
   bucketKind: BucketKind
   buckets: DashboardBucket[]
}

export interface RangeSearchParams {
   range?: string
   from?: string
   to?: string
}

/** Custom ranges are clamped so one pathological URL cannot build a 10-year chart. */
export const MAX_CUSTOM_DAYS = 92

const FA_DIGITS = [
   runtimeT('messageLine50'),
   runtimeT('messageLine50_2'),
   runtimeT('messageLine50_3'),
   runtimeT('messageLine50_4'),
   runtimeT('messageLine50_5'),
   runtimeT('messageLine50_6'),
   runtimeT('messageLine50_7'),
   runtimeT('messageLine50_8'),
   runtimeT('messageLine50_9'),
   runtimeT('messageLine50_10'),
] as const

export const toFaDigits = (value: string | number): string =>
   String(value).replaceAll(/\d/g, (digit) => FA_DIGITS[Number(digit)])

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

/**
 * Strict Gregorian `yyyy-MM-dd` parser at local midnight; rejects rollovers.
 * Kept for the calendar UI, which works in wall-clock days; window bounds
 * use `parseTehranIsoDay` from `@/lib/tehran-time` instead.
 */
export const parseIsoDate = (value?: string): Date | null => {
   if (!value) return null
   const match = ISO_DATE.exec(value)
   if (!match) return null
   const year = Number(match[1])
   const month = Number(match[PAIR_COUNT])
   const day = Number(match[TRIPLE_COUNT])
   const date = new Date(year, month - 1, day)
   if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
   ) {
      return null
   }
   return startOfDay(date)
}

const tehranCalendarDayNumber = (date: Date): number => {
   const parts = tehranParts(date)
   return (
      Date.UTC(parts.year, parts.month - 1, parts.day) / MILLISECONDS_PER_DAY
   )
}

/** Index of `date` inside the bucket list; pass `base` for the previous window. */
export const bucketIndexFor = (
   range: DashboardRange,
   date: Date,
   base?: Date
): number => {
   const origin = base ?? range.from
   if (range.bucketKind === HOUR) {
      return Math.floor(
         (date.getTime() - origin.getTime()) / MILLISECONDS_PER_HOUR
      )
   }
   return tehranCalendarDayNumber(date) - tehranCalendarDayNumber(origin)
}

const buildBuckets = (
   from: Date,
   to: Date,
   kind: BucketKind
): DashboardBucket[] => {
   if (kind === HOUR) {
      return Array.from({ length: HOURS_PER_DAY }, (_, index) => {
         const start = new Date(from.getTime() + index * MILLISECONDS_PER_HOUR)
         const hour = String(tehranParts(start).hour).padStart(PAIR_COUNT, '0')
         return {
            start,
            end: new Date(start.getTime() + MILLISECONDS_PER_HOUR),
            label: runtimeT('labelLine97', { value0: toFaDigits(hour) }),
         }
      })
   }
   const spanDays = Math.round(
      (to.getTime() - from.getTime()) / MILLISECONDS_PER_DAY
   )
   return Array.from({ length: spanDays }, (_, index) => {
      const start = addTehranDays(from, index)
      return {
         start,
         end: addTehranDays(start, 1),
         label: toFaDigits(
            format(tehranWallDate(start), D_MMMM, { locale: faIR })
         ),
      }
   })
}

const makeRange = (
   key: RangeKey,
   from: Date,
   to: Date,
   bucketKind: BucketKind,
   now: Date
): DashboardRange => {
   const spanDays = Math.round(
      (to.getTime() - from.getTime()) / MILLISECONDS_PER_DAY
   )
   const previousFrom = addTehranDays(from, -spanDays)
   const elapsedMs = Math.min(
      Math.max(now.getTime() - from.getTime(), 0),
      to.getTime() - from.getTime()
   )
   return {
      key,
      from,
      to,
      previousFrom,
      previousTo: from,
      previousComparableTo: new Date(previousFrom.getTime() + elapsedMs),
      bucketKind,
      buckets: buildBuckets(from, to, bucketKind),
   }
}

export const resolveDashboardRange = (
   search?: RangeSearchParams,
   now: Date = new Date()
): DashboardRange => {
   const today = tehranDayStart(now)
   const key: RangeKey =
      search?.range === TODAY ||
      search?.range === VALUE_7D ||
      search?.range === VALUE_30D ||
      search?.range === CUSTOM
         ? search.range
         : VALUE_30D

   if (key === TODAY) {
      return makeRange(TODAY, today, addTehranDays(today, 1), HOUR, now)
   }

   if (key === VALUE_7D || key === VALUE_30D) {
      const days = key === VALUE_7D ? CONST_DAYS_KEY_7 : CONST_DAYS_KEY_30
      return makeRange(
         key,
         addTehranDays(today, -(days - 1)),
         addTehranDays(today, 1),
         STRING_RETURN_MAKE_RANGE_KEY_AD,
         now
      )
   }

   const fromDay = parseTehranIsoDay(search?.from)
   const toDay = parseTehranIsoDay(search?.to)
   if (
      !fromDay ||
      !toDay ||
      fromDay.start > toDay.start ||
      toDay.start > today
   ) {
      /* Unset/invalid/future custom windows fall back to the safest default.
         A single-day window (from === to) is valid and means that day. */
      return makeRange(
         VALUE_30D,
         addTehranDays(today, DEFAULT_WINDOW_START_OFFSET),
         addTehranDays(today, 1),
         STRING_RETURN_MAKE_RANGE_KEY_AD,
         now
      )
   }
   const to = toDay.endExclusive
   const span = Math.round(
      (to.getTime() - fromDay.start.getTime()) / MILLISECONDS_PER_DAY
   )
   const clampedFrom =
      span > MAX_CUSTOM_DAYS
         ? addTehranDays(to, -MAX_CUSTOM_DAYS)
         : fromDay.start
   return makeRange(
      CUSTOM,
      clampedFrom,
      to,
      STRING_RETURN_MAKE_RANGE_KEY_AD,
      now
   )
}

/** `yyyy-MM-dd` of the Tehran calendar day — the URL contract for custom ranges. */
export const toIsoDate = (date: Date): string => tehranIsoDate(date)

/** «۱۰ آبان» — compact Jalali day-month label (used for the custom-range button). */
export const shortJalaliLabel = (date: Date): string =>
   toFaDigits(format(tehranWallDate(date), D_MMMM, { locale: faIR }))

/** «چهارشنبه ۱۱ آذر» — the greeting line for the page header. */
export const greetingDateLabel = (now: Date = new Date()): string =>
   toFaDigits(format(tehranWallDate(now), EEEE_D_MMMM, { locale: faIR }))
