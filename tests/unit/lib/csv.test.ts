import {
   buildCsv,
   csvCell,
   formatJalaliDate,
   normalizePersianText,
} from '@/lib/csv'

describe('csvCell', () => {
   it('quotes the chosen delimiter, line breaks, and embedded quotes', () => {
      expect(csvCell('زنانه, «ویژه»')).toBe('"زنانه, «ویژه»"')
      expect(csvCell('زنانه; ویژه', { delimiter: ';' })).toBe('"زنانه; ویژه"')
      expect(csvCell('say "yes"')).toBe('"say ""yes"""')
      expect(csvCell('line one\nline two')).toBe('"line one\nline two"')
      expect(csvCell('line one\rline two')).toBe('"line one\rline two"')
   })

   it.each([
      ['=1+1', "'=1+1"],
      ['+SUM(A1)', "'+SUM(A1)"],
      ['-2+3', "'-2+3"],
      ['@cmd', "'@cmd"],
      ['\t=1', "'\t=1"],
      ['\r=1', '"\'\r=1"'],
      ['  +SUM(A1:A2)', "'  +SUM(A1:A2)"],
      ['\n=1', '"\'\n=1"'],
   ])('neutralizes spreadsheet formula text %j', (value, expected) => {
      expect(csvCell(value)).toBe(expected)
   })

   it('keeps numeric cells and phone-number text usable', () => {
      expect(csvCell(-125)).toBe('-125')
      // +98 numbers are intentionally exempt from the formula guard.
      expect(csvCell('+989121234567')).toBe('+989121234567')
      expect(csvCell('+98 912 123 4567')).toBe('+98 912 123 4567')
      expect(csvCell('+98-912-1234567')).toBe('+98-912-1234567')
      expect(csvCell(true)).toBe('true')
      expect(csvCell(null)).toBe('')
      expect(csvCell(void 0)).toBe('')
   })
})

describe('buildCsv', () => {
   it('starts with a BOM, uses CRLF, and allows a semicolon delimiter without sep= row', () => {
      expect(
         buildCsv({
            headers: ['نام', 'تعداد'],
            rows: [['کیف; زنانه', 12]],
            delimiter: ';',
         })
      ).toBe('\uFEFFنام;تعداد\r\n"کیف; زنانه";12')
   })

   it('escapes header cells and refuses misaligned rows', () => {
      expect(buildCsv({ headers: ['a,b'], rows: [] })).toBe('\uFEFF"a,b"')
      expect(() => buildCsv({ headers: ['a'], rows: [[1, 2]] })).toThrow(
         'CSV_COLUMN_COUNT_MISMATCH'
      )
   })
})

describe('exported Persian text and dates', () => {
   it('normalizes Arabic letters and removes bidi controls without losing ZWNJ', () => {
      expect(normalizePersianText('كتاب\u200Cها\u202E\u200F\u2066')).toBe(
         'کتاب\u200Cها'
      )
      expect(csvCell('كالا')).toBe('کالا')
   })

   it('writes Jalali YYYY/MM/DD with Latin digits', () => {
      expect(formatJalaliDate(new Date('2026-12-04T00:00:00Z'))).toBe(
         '1405/09/13'
      )
   })

   it('uses the Tehran day, not the UTC day, near midnight', () => {
      /* 20:45Z is 00:15 the next day in Tehran. */
      expect(formatJalaliDate(new Date('2026-12-03T20:45:00Z'))).toBe(
         '1405/09/13'
      )
   })
})
