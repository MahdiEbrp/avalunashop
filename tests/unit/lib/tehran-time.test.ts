import {
   addTehranDays,
   parseTehranIsoDay,
   tehranDayStart,
   tehranIsoDate,
   tehranParts,
} from '@/lib/tehran-time'

describe('tehranDayStart', () => {
   it('maps 00:30 Tehran to that Tehran day, not the UTC day', () => {
      /* 2026-12-01T21:00Z is 2026-12-02 00:30 in Tehran. */
      const start = tehranDayStart(new Date('2026-12-01T21:00:00Z'))
      expect(start.toISOString()).toBe('2026-12-01T20:30:00.000Z')
      expect(tehranIsoDate(new Date('2026-12-01T21:00:00Z'))).toBe('2026-12-02')
   })

   it('keeps 23:59 Tehran on the same day', () => {
      const start = tehranDayStart(new Date('2026-12-02T20:29:00Z'))
      expect(start.toISOString()).toBe('2026-12-01T20:30:00.000Z')
   })
})

describe('addTehranDays', () => {
   it('steps whole Tehran calendar days', () => {
      const start = tehranDayStart(new Date('2026-12-02T12:00:00Z'))
      expect(addTehranDays(start, 1).toISOString()).toBe(
         '2026-12-02T20:30:00.000Z'
      )
      expect(addTehranDays(start, -7).toISOString()).toBe(
         '2026-11-24T20:30:00.000Z'
      )
   })
})

describe('tehranParts', () => {
   it('reports Tehran wall-clock fields', () => {
      expect(tehranParts(new Date('2026-12-02T05:30:00Z'))).toEqual({
         year: 2026,
         month: 12,
         day: 2,
         hour: 9,
         minute: 0,
         second: 0,
      })
   })
})

describe('parseTehranIsoDay', () => {
   it('parses a Tehran day with an exclusive next-day bound', () => {
      const day = parseTehranIsoDay('2026-12-02')
      expect(day?.start.toISOString()).toBe('2026-12-01T20:30:00.000Z')
      expect(day?.endExclusive.toISOString()).toBe('2026-12-02T20:30:00.000Z')
   })

   it('accepts Persian and Arabic digits', () => {
      expect(parseTehranIsoDay('۲۰۲۶-۱۲-۰۲')?.start.toISOString()).toBe(
         '2026-12-01T20:30:00.000Z'
      )
      expect(parseTehranIsoDay('٢٠٢٦-١٢-٠٢')?.start.toISOString()).toBe(
         '2026-12-01T20:30:00.000Z'
      )
   })

   it('rejects rollover and malformed dates', () => {
      expect(parseTehranIsoDay('2026-02-31')).toBeNull()
      expect(parseTehranIsoDay('2026-13-01')).toBeNull()
      expect(parseTehranIsoDay('garbage')).toBeNull()
      expect(parseTehranIsoDay()).toBeNull()
      expect(parseTehranIsoDay('')).toBeNull()
   })
})
