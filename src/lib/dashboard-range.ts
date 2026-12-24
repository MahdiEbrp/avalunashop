/**
 * Pure date-range logic for the admin dashboard («امروز / ۷ روز / ۳۰ روز /
 * بازه دلخواه»). All bucketing happens in local time; the URL speaks ISO
 * Gregorian (`yyyy-MM-dd`) while the calendar UI and labels speak Jalali.
 */
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { format as formatGregorian } from 'date-fns'
import {
   addDays,
   addHours,
   differenceInCalendarDays,
   differenceInHours,
   eachDayOfInterval,
   eachHourOfInterval,
   format,
   startOfDay,
} from 'date-fns-jalali'
import { faIR } from 'date-fns-jalali/locale'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const DEFAULT_WINDOW_START_OFFSET = -29
const PAIR_COUNT = 2
const TRIPLE_COUNT = 3
const HOUR = 'hour' as const
const STRING_LABEL_RUNTIME_T_LABEL_LI = 'HH' as const
const D_MMMM = 'd MMMM' as const
const TODAY = 'today' as const
const VALUE_7D = '7d' as const
const VALUE_30D = '30d' as const
const CUSTOM = 'custom' as const
const CONST_DAYS_KEY_7 = 7
const CONST_DAYS_KEY_30 = 30
const STRING_RETURN_MAKE_RANGE_KEY_AD = 'day' as const
const YYYY_MM_DD = 'yyyy-MM-dd' as const
const EEEE_D_MMMM = 'EEEE d MMMM' as const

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
   /** Inclusive window start. */
   from: Date
   /** Exclusive window end. */
   to: Date
   /** Same-length window immediately preceding `from`. */
   previousFrom: Date
   previousTo: Date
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

/** Strict Gregorian `yyyy-MM-dd` parser (local midnight); rejects rollovers. */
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

/** Index of `date` inside the bucket list; pass `base` for the previous window. */
export const bucketIndexFor = (
   range: DashboardRange,
   date: Date,
   base?: Date
): number => {
   const origin = base ?? range.from
   if (range.bucketKind === HOUR) return differenceInHours(date, origin)
   return differenceInCalendarDays(date, origin)
}

const buildBuckets = (
   from: Date,
   to: Date,
   kind: BucketKind
): DashboardBucket[] => {
   if (kind === HOUR) {
      return eachHourOfInterval({ start: from, end: addHours(to, -1) }).map(
         (hour) => ({
            start: hour,
            end: addHours(hour, 1),
            label: runtimeT('labelLine97', {
               value0: toFaDigits(
                  format(hour, STRING_LABEL_RUNTIME_T_LABEL_LI)
               ),
            }),
         })
      )
   }
   return eachDayOfInterval({ start: from, end: addDays(to, -1) }).map(
      (day) => ({
         start: day,
         end: addDays(day, 1),
         label: toFaDigits(format(day, D_MMMM, { locale: faIR })),
      })
   )
}

const makeRange = (
   key: RangeKey,
   from: Date,
   to: Date,
   bucketKind: BucketKind
): DashboardRange => {
   const spanDays = differenceInCalendarDays(to, from)
   return {
      key,
      from,
      to,
      previousFrom: addDays(from, -spanDays),
      previousTo: from,
      bucketKind,
      buckets: buildBuckets(from, to, bucketKind),
   }
}

export const resolveDashboardRange = (
   search?: RangeSearchParams,
   now: Date = new Date()
): DashboardRange => {
   const today = startOfDay(now)
   const key: RangeKey =
      search?.range === TODAY ||
      search?.range === VALUE_7D ||
      search?.range === VALUE_30D ||
      search?.range === CUSTOM
         ? search.range
         : VALUE_30D

   if (key === TODAY) {
      return makeRange(TODAY, today, addDays(today, 1), HOUR)
   }

   if (key === VALUE_7D || key === VALUE_30D) {
      const days = key === VALUE_7D ? CONST_DAYS_KEY_7 : CONST_DAYS_KEY_30
      return makeRange(
         key,
         addDays(today, -(days - 1)),
         addDays(today, 1),
         STRING_RETURN_MAKE_RANGE_KEY_AD
      )
   }

   const from = parseIsoDate(search?.from)
   const toDate = parseIsoDate(search?.to)
   if (!from || !toDate || from >= toDate || toDate > today) {
      /* Unset/invalid/future custom windows fall back to the safest default. */
      return makeRange(
         VALUE_30D,
         addDays(today, DEFAULT_WINDOW_START_OFFSET),
         addDays(today, 1),
         STRING_RETURN_MAKE_RANGE_KEY_AD
      )
   }
   const to = addDays(toDate, 1)
   const span = differenceInCalendarDays(to, from)
   const clampedFrom =
      span > MAX_CUSTOM_DAYS ? addDays(to, -MAX_CUSTOM_DAYS) : from
   return makeRange(CUSTOM, clampedFrom, to, STRING_RETURN_MAKE_RANGE_KEY_AD)
}

/** `yyyy-MM-dd` in local time (Gregorian) — the URL contract for custom ranges. */
export const toIsoDate = (date: Date): string =>
   formatGregorian(date, YYYY_MM_DD)

/** «۱۰ آبان» — compact Jalali day-month label (used for the custom-range button). */
export const shortJalaliLabel = (date: Date): string =>
   toFaDigits(format(date, D_MMMM, { locale: faIR }))

/** «چهارشنبه ۱۱ آذر» — the greeting line for the page header. */
export const greetingDateLabel = (now: Date = new Date()): string =>
   toFaDigits(format(now, EEEE_D_MMMM, { locale: faIR }))
