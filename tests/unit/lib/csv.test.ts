import { csvCell } from '@/lib/csv'

describe('csvCell', () => {
   it('quotes delimiters, line breaks, and doubles embedded quotes', () => {
      expect(csvCell('زنانه, «ویژه»')).toBe('"زنانه, «ویژه»"')
      expect(csvCell('say "yes"')).toBe('"say ""yes"""')
      expect(csvCell('line one\nline two')).toBe('"line one\nline two"')
   })

   it('neutralizes spreadsheet formulas only in text cells', () => {
      expect(csvCell('=HYPERLINK("https://bad.test")')).toBe(
         `"'=HYPERLINK(""https://bad.test"")"`
      )
      expect(csvCell('  +SUM(A1:A2)')).toBe("'  +SUM(A1:A2)")
      expect(csvCell(-125)).toBe('-125')
   })

   it('preserves booleans and normalizes nullable values', () => {
      expect(csvCell(true)).toBe('true')
      expect(csvCell(null)).toBe('')
      expect(csvCell(undefined)).toBe('')
   })
})
