import { buildXlsx } from '@/lib/xlsx'
import JSZip from 'jszip'

async function parts(input: Parameters<typeof buildXlsx>[0]) {
   const zip = await JSZip.loadAsync(await buildXlsx(input))
   return {
      zip,
      workbook: await zip.file('xl/workbook.xml')?.async('text'),
      sheet: await zip.file('xl/worksheets/sheet1.xml')?.async('text'),
      styles: await zip.file('xl/styles.xml')?.async('text'),
   }
}

describe('bounded XLSX writer', () => {
   it('creates a right-to-left frozen sheet with numeric, boolean and safe text cells', async () => {
      const { zip, workbook, sheet, styles } = await parts({
         sheetName: 'سفارش‌ها & تست',
         columns: [
            { header: 'متن', kind: 'text' },
            { header: 'تعداد', kind: 'number' },
            { header: 'فعال' },
         ],
         rows: [
            ['=1+1 <&> "\t\n', 23, true],
            ['@SUM(1)', 0, false],
         ],
      })
      expect(Object.keys(zip.files)).toEqual(
         expect.arrayContaining([
            '[Content_Types].xml',
            '_rels/.rels',
            'xl/workbook.xml',
            'xl/_rels/workbook.xml.rels',
            'xl/styles.xml',
            'xl/worksheets/sheet1.xml',
         ])
      )
      expect(workbook).toContain('سفارش‌ها &amp; تست')
      expect(sheet).toContain('rightToLeft="1"')
      expect(sheet).toContain('state="frozen"')
      expect(sheet).toContain('topLeftCell="A2"')
      expect(sheet).toContain('=1+1 &lt;&amp;&gt; &quot;\t\n')
      expect(sheet).toContain('<c r="B2" s="0" t="n"><v>23</v></c>')
      expect(sheet).toContain('<c r="C2" s="0" t="b"><v>1</v></c>')
      expect(sheet).toContain('<c r="C3" s="0" t="b"><v>0</v></c>')
      expect(sheet).not.toContain('<f>')
      expect(styles).toContain('numFmtId="49"')
      expect(styles).toContain('horizontal="right"')
   })

   it('escapes XML and preserves the 27th column without a formula', async () => {
      const columns = Array.from({ length: 27 }, (_, index) => ({
         header: String(index),
         kind: 'text' as const,
      }))
      const { sheet } = await parts({
         sheetName: 'تحلیل',
         columns,
         rows: [
            Array.from({ length: 26 }, () => 'x').concat('a\u0000b\uD800&'),
         ],
      })
      expect(sheet).toContain('r="AA2"')
      expect(sheet).toContain('ab\uFFFD&amp;')
      expect(sheet).not.toContain('\u0000')
   })

   it('rejects invalid sheet names, non-finite numeric values and oversized or ragged data', async () => {
      const base = {
         sheetName: 'test',
         columns: [{ header: 'n' }],
         rows: [[1]],
      }
      await expect(buildXlsx({ ...base, sheetName: '../bad' })).rejects.toThrow(
         'INVALID_XLSX_SHEET_NAME'
      )
      await expect(
         buildXlsx({ ...base, rows: [[Number.NaN]] })
      ).rejects.toThrow('INVALID_XLSX_NUMBER')
      await expect(buildXlsx({ ...base, rows: [[]] })).rejects.toThrow(
         'XLSX_COLUMN_COUNT_MISMATCH'
      )
      await expect(
         buildXlsx({ ...base, rows: Array.from({ length: 5001 }, () => [1]) })
      ).rejects.toThrow('XLSX_ROW_LIMIT')
   })
})
