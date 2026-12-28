/**
 * Asia/Tehran calendar math for the admin panel, independent of the server
 * timezone. Production runs on UTC hosts (Vercel default), so every admin
 * day boundary and date display must name Tehran explicitly instead of
 * trusting local time — otherwise «امروز» starts at 03:30 Tehran and the
 * dashboard disagrees with the orders date filter.
 *
 * Offsets are derived through Intl with the IANA zone rather than a fixed
 * +03:30, so the math stays correct if Iran ever reintroduces DST.
 */
import { toLatinDigits } from '@/lib/digits'

export const TEHRAN_TIME_ZONE = 'Asia/Tehran' as const

const MILLISECONDS_PER_SECOND = 1000
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const PAIR_COUNT = 2
const TRIPLE_COUNT = 3
const PAD_WIDTH = 2

export interface TehranParts {
   year: number
   month: number
   day: number
   hour: number
   minute: number
   second: number
}

const partsFormatter = new Intl.DateTimeFormat('en-US', {
   timeZone: TEHRAN_TIME_ZONE,
   year: 'numeric',
   month: '2-digit',
   day: '2-digit',
   hour: '2-digit',
   minute: '2-digit',
   second: '2-digit',
   hourCycle: 'h23',
})

/** Wall-clock fields of `date` as seen in Tehran. */
export const tehranParts = (date: Date): TehranParts => {
   const values: Record<string, number> = {}
   for (const part of partsFormatter.formatToParts(date)) {
      if (part.type !== 'literal') values[part.type] = Number(part.value)
   }
   return {
      year: values.year,
      month: values.month,
      day: values.day,
      hour: values.hour % 24,
      minute: values.minute,
      second: values.second,
   }
}

/** Tehran's UTC offset (ms) at the given instant. */
const tehranOffsetMs = (date: Date): number => {
   const parts = tehranParts(date)
   const wallAsUtc = Date.UTC(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
   )
   const instantSeconds =
      Math.floor(date.getTime() / MILLISECONDS_PER_SECOND) *
      MILLISECONDS_PER_SECOND
   return wallAsUtc - instantSeconds
}

const dayStartFromParts = (year: number, month: number, day: number): Date => {
   const wallMidnightUtc = Date.UTC(year, month - 1, day)
   let start = wallMidnightUtc - tehranOffsetMs(new Date(wallMidnightUtc))
   /* Re-derive once at the candidate instant: near a DST transition the
      offset at UTC midnight can differ from the offset at Tehran midnight. */
   const refined = wallMidnightUtc - tehranOffsetMs(new Date(start))
   if (refined !== start) start = refined
   return new Date(start)
}

/** Instant of Tehran midnight on the Tehran calendar day containing `date`. */
export const tehranDayStart = (date: Date): Date => {
   const parts = tehranParts(date)
   return dayStartFromParts(parts.year, parts.month, parts.day)
}

/** Tehran calendar-day arithmetic on a Tehran day-start instant. */
export const addTehranDays = (dayStart: Date, days: number): Date => {
   const parts = tehranParts(dayStart)
   const shifted = new Date(
      Date.UTC(parts.year, parts.month - 1, parts.day + days)
   )
   return dayStartFromParts(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth() + 1,
      shifted.getUTCDate()
   )
}

/**
 * A Date whose *local* fields equal Tehran wall-clock fields, for formatters
 * that read local getters (date-fns-jalali). Only format it — never persist
 * or compare it as an instant.
 */
export const tehranWallDate = (date: Date): Date => {
   const parts = tehranParts(date)
   return new Date(
      parts.year,
      parts.month - 1,
      parts.day,
      parts.hour,
      parts.minute,
      parts.second
   )
}

/** `yyyy-MM-dd` (Gregorian) of the Tehran calendar day containing `date`. */
const pad2 = (value: number): string => String(value).padStart(PAD_WIDTH, '0')

export const tehranIsoDate = (date: Date): string => {
   const parts = tehranParts(date)
   return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`
}

export interface TehranIsoDay {
   /** Tehran midnight at the start of the day. */
   start: Date
   /** Tehran midnight at the start of the next day (exclusive bound). */
   endExclusive: Date
}

/**
 * Strict Gregorian `yyyy-MM-dd` day parser in Tehran. Persian/Arabic digits
 * are normalized first; rollover dates such as 2026-02-31 are rejected
 * instead of silently becoming 3 March.
 */
export const parseTehranIsoDay = (
   value?: string | null
): TehranIsoDay | null => {
   if (!value) return null
   const match = ISO_DATE.exec(toLatinDigits(value.trim()))
   if (!match) return null
   const year = Number(match[1])
   const month = Number(match[PAIR_COUNT])
   const day = Number(match[TRIPLE_COUNT])
   const probe = new Date(Date.UTC(year, month - 1, day))
   if (
      probe.getUTCFullYear() !== year ||
      probe.getUTCMonth() !== month - 1 ||
      probe.getUTCDate() !== day
   ) {
      return null
   }
   const start = dayStartFromParts(year, month, day)
   return { start, endExclusive: addTehranDays(start, 1) }
}
