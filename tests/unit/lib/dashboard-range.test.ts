import {
   MAX_CUSTOM_DAYS,
   bucketIndexFor,
   greetingDateLabel,
   parseIsoDate,
   resolveDashboardRange,
   shortJalaliLabel,
   toFaDigits,
   toIsoDate,
} from '@/lib/dashboard-range'
import { differenceInCalendarDays } from 'date-fns-jalali'

/* All range math is pinned to a fixed "now": 2026-12-02 15:30 Tehran. */
const NOW = new Date('2026-12-02T12:00:00Z')

describe('toFaDigits', () => {
   it('maps ASCII digits to Persian digits and leaves other characters alone', () => {
      expect(toFaDigits('1405-09-11')).toBe('۱۴۰۵-۰۹-۱۱')
      expect(toFaDigits(123)).toBe('۱۲۳')
   })
})

describe('toIsoDate', () => {
   it('emits the Tehran yyyy-MM-dd, not the server-local one', () => {
      /* 21:00Z is already 00:30 the next day in Tehran. */
      expect(toIsoDate(new Date('2026-01-04T21:00:00Z'))).toBe('2026-01-05')
   })
})

describe('parseIsoDate', () => {
   it('parses a strict ISO date at local midnight', () => {
      const date = parseIsoDate('2026-11-05')
      expect(date?.getFullYear()).toBe(2026)
      expect(date?.getMonth()).toBe(10)
      expect(date?.getDate()).toBe(5)
   })

   it('rejects malformed input', () => {
      expect(parseIsoDate()).toBeNull()
      expect(parseIsoDate('')).toBeNull()
      expect(parseIsoDate('2026/11/05')).toBeNull()
      expect(parseIsoDate('2026-2-5')).toBeNull()
   })

   it('rejects rollover dates such as 31 February', () => {
      expect(parseIsoDate('2026-02-31')).toBeNull()
      expect(parseIsoDate('2026-13-01')).toBeNull()
   })
})

describe('resolveDashboardRange', () => {
   it('defaults to 30d when no arguments are given at all', () => {
      const range = resolveDashboardRange()
      expect(range.key).toBe('30d')
      expect(range.buckets).toHaveLength(30)
   })

   it('defaults to 30d when no search params are given', () => {
      const range = resolveDashboardRange({}, NOW)
      expect(range.key).toBe('30d')
      expect(range.bucketKind).toBe('day')
      expect(range.buckets).toHaveLength(30)
      expect(differenceInCalendarDays(range.to, range.from)).toBe(30)
      expect(
         differenceInCalendarDays(range.previousTo, range.previousFrom)
      ).toBe(30)
   })

   it('falls back to 30d for an unknown range key', () => {
      expect(resolveDashboardRange({ range: 'year' }, NOW).key).toBe('30d')
   })

   it('resolves »today« to 24 hourly buckets', () => {
      const range = resolveDashboardRange({ range: 'today' }, NOW)
      expect(range.key).toBe('today')
      expect(range.bucketKind).toBe('hour')
      expect(range.buckets).toHaveLength(24)
      expect(toIsoDate(range.from)).toBe('2026-12-02')
      expect(range.buckets[0].label).toBe('۰۰:۰۰')
      expect(differenceInCalendarDays(range.to, range.from)).toBe(1)
   })

   it('resolves 7d to 7 daily buckets', () => {
      const range = resolveDashboardRange({ range: '7d' }, NOW)
      expect(range.key).toBe('7d')
      expect(range.buckets).toHaveLength(7)
      expect(differenceInCalendarDays(range.to, range.from)).toBe(7)
      expect(range.previousTo).toEqual(range.from)
   })

   it('resolves 30d explicitly', () => {
      expect(resolveDashboardRange({ range: '30d' }, NOW).key).toBe('30d')
   })

   it('resolves a valid custom window', () => {
      const range = resolveDashboardRange(
         { range: 'custom', from: '2026-10-15', to: '2026-11-14' },
         NOW
      )
      expect(range.key).toBe('custom')
      expect(range.buckets).toHaveLength(31)
      expect(toIsoDate(range.from)).toBe('2026-10-15')
      expect(toIsoDate(range.to)).toBe('2026-11-15')
      expect(differenceInCalendarDays(range.to, range.from)).toBe(31)
   })

   it('falls back to 30d when the custom window is incomplete', () => {
      expect(resolveDashboardRange({ range: 'custom' }, NOW).key).toBe('30d')
      expect(
         resolveDashboardRange({ range: 'custom', from: '2026-11-01' }, NOW).key
      ).toBe('30d')
      expect(
         resolveDashboardRange({ range: 'custom', to: '2026-11-01' }, NOW).key
      ).toBe('30d')
   })

   it('falls back to 30d for an invalid custom window', () => {
      expect(
         resolveDashboardRange(
            { range: 'custom', from: 'garbage', to: '2026-11-14' },
            NOW
         ).key
      ).toBe('30d')
   })

   it('accepts a single-day custom window as that Tehran day', () => {
      const range = resolveDashboardRange(
         { range: 'custom', from: '2026-11-14', to: '2026-11-14' },
         NOW
      )
      expect(range.key).toBe('custom')
      expect(range.buckets).toHaveLength(1)
      expect(range.from.toISOString()).toBe('2026-11-13T20:30:00.000Z')
      expect(range.to.toISOString()).toBe('2026-11-14T20:30:00.000Z')
   })

   it('starts today at Tehran midnight even on a UTC server', () => {
      /* 21:00Z on 1 Dec is 00:30 Tehran on 2 Dec: "today" is 2 Dec. */
      const range = resolveDashboardRange(
         { range: 'today' },
         new Date('2026-12-01T21:00:00Z')
      )
      expect(range.from.toISOString()).toBe('2026-12-01T20:30:00.000Z')
      expect(bucketIndexFor(range, new Date('2026-12-01T21:00:00Z'))).toBe(0)
   })

   it('clips the previous window to the elapsed portion for KPI deltas', () => {
      /* NOW is 15:30 Tehran; yesterday-so-far ends at 15:30 yesterday. */
      const range = resolveDashboardRange({ range: 'today' }, NOW)
      expect(range.previousFrom.toISOString()).toBe('2026-11-30T20:30:00.000Z')
      expect(range.previousComparableTo.toISOString()).toBe(
         '2026-12-01T12:00:00.000Z'
      )
      expect(range.previousTo).toEqual(range.from)
   })

   it('does not clip a fully elapsed custom window', () => {
      const range = resolveDashboardRange(
         { range: 'custom', from: '2026-11-01', to: '2026-11-07' },
         NOW
      )
      expect(range.previousComparableTo).toEqual(range.previousTo)
   })

   it('falls back to 30d when from is after to', () => {
      expect(
         resolveDashboardRange(
            { range: 'custom', from: '2026-11-14', to: '2026-11-01' },
            NOW
         ).key
      ).toBe('30d')
   })

   it('falls back to 30d when the custom window ends in the future', () => {
      const future = toIsoDate(new Date(NOW.getTime() + 86_400_000))
      expect(
         resolveDashboardRange(
            { range: 'custom', from: '2026-11-01', to: future },
            NOW
         ).key
      ).toBe('30d')
   })

   it('clamps an oversized custom window to MAX_CUSTOM_DAYS', () => {
      const range = resolveDashboardRange(
         { range: 'custom', from: '2025-01-01', to: '2026-11-30' },
         NOW
      )
      expect(range.key).toBe('custom')
      expect(differenceInCalendarDays(range.to, range.from)).toBe(
         MAX_CUSTOM_DAYS
      )
      expect(range.buckets).toHaveLength(MAX_CUSTOM_DAYS)
   })
})

describe('bucketIndexFor', () => {
   it('indexes by calendar day for daily ranges', () => {
      const range = resolveDashboardRange({ range: '7d' }, NOW)
      expect(bucketIndexFor(range, range.from)).toBe(0)
      expect(
         bucketIndexFor(range, new Date(range.from.getTime() + 86_400_000))
      ).toBe(1)
   })

   it('indexes by absolute hour for today even across 3am DST boundaries', () => {
      const range = resolveDashboardRange({ range: 'today' }, NOW)
      expect(bucketIndexFor(range, range.from)).toBe(0)
      expect(
         bucketIndexFor(range, new Date(range.from.getTime() + 5 * 3_600_000))
      ).toBe(5)
   })

   it('indexes the previous window from its own base', () => {
      const range = resolveDashboardRange({ range: '7d' }, NOW)
      expect(
         bucketIndexFor(range, range.previousFrom, range.previousFrom)
      ).toBe(0)
   })
})

describe('shortJalaliLabel', () => {
   it('formats day and month in Jalali with Persian digits', () => {
      expect(shortJalaliLabel(new Date('2026-11-01T08:30:00Z'))).toBe('۱۰ آبان')
   })
})

describe('greetingDateLabel', () => {
   it('formats the fixed day in Persian digits and calendar', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-12-02T06:30:00Z'))
      expect(greetingDateLabel()).toBe('چهارشنبه ۱۱ آذر')
      vi.useRealTimers()
   })
})
