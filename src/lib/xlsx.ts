import JSZip from 'jszip'

/** Minimal OOXML writer for the bounded, single-sheet admin export format.
 * Values are never interpreted as formulas: all strings use inlineStr, even
 * when they begin with =, +, - or @. No templates or external files are read.
 */
export interface XlsxColumn {
   header: string
   kind?: 'text' | 'number' | 'date'
}

export interface XlsxInput {
   sheetName: string
   columns: readonly XlsxColumn[]
   rows: readonly (readonly (string | number | boolean)[])[]
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
/* eslint-disable unicorn/prefer-https -- OOXML namespace identifiers are fixed HTTP URIs; https breaks readers. */
const MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL =
   'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
/* eslint-enable unicorn/prefer-https -- End of canonical OOXML namespace IDs. */

function escapeXml(value: string): string {
   // XML 1.0 rejects control characters and unpaired UTF-16 surrogates.
   return value
      .replaceAll(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
      .replaceAll(
         /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
         '\uFFFD'
      )
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&apos;')
}

function columnName(index: number): string {
   let name = ''
   for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
      name = String.fromCodePoint(65 + ((n - 1) % 26)) + name
   }
   return name
}

function cell(
   value: string | number | boolean,
   reference: string,
   style: number
): string {
   if (typeof value === 'string') {
      return `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
   }
   if (typeof value === 'boolean') {
      return `<c r="${reference}" s="${style}" t="b"><v>${value ? 1 : 0}</v></c>`
   }
   // A non-finite number is not a valid OOXML numeric cell.
   if (!Number.isFinite(value)) throw new Error('INVALID_XLSX_NUMBER')
   return `<c r="${reference}" s="${style}" t="n"><v>${value}</v></c>`
}

function worksheet({ sheetName, columns, rows }: XlsxInput): string {
   if (!sheetName || sheetName.length > 31 || /[\\/*?:\[\]]/.test(sheetName)) {
      throw new Error('INVALID_XLSX_SHEET_NAME')
   }
   const widths = columns.map((column, index) =>
      Math.min(
         50,
         Math.max(
            12,
            column.header.length + 2,
            ...rows.map((row) => String(row[index] ?? '').length + 2)
         )
      )
   )
   const cols = widths
      .map(
         (width, index) =>
            `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
      )
      .join('')
   const header = columns
      .map((column, index) => cell(column.header, `${columnName(index)}1`, 2))
      .join('')
   const data = rows.map((row, rowIndex) => {
      if (row.length !== columns.length)
         throw new Error('XLSX_COLUMN_COUNT_MISMATCH')
      const cells = row
         .map((value, index) =>
            cell(
               value,
               `${columnName(index)}${rowIndex + 2}`,
               columns[index].kind === 'text' ? 1 : 0
            )
         )
         .join('')
      return `<row r="${rowIndex + 2}">${cells}</row>`
   })
   // OOXML sheet views keep the first row frozen and the sheet right-to-left.
   return `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><cols>${cols}</cols><sheetData><row r="1">${header}</row>${data.join('')}</sheetData></worksheet>`
}

/** Style 0: right-aligned value; 1: text format (@); 2: bold heading. */
const styles = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

export async function buildXlsx(input: XlsxInput): Promise<Uint8Array> {
   if (input.rows.length > 5000) throw new Error('XLSX_ROW_LIMIT')
   const zip = new JSZip()
   zip.file(
      '[Content_Types].xml',
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`
   )
   zip.file(
      '_rels/.rels',
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
   )
   zip.file(
      'xl/workbook.xml',
      `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets><sheet name="${escapeXml(input.sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`
   )
   zip.file(
      'xl/_rels/workbook.xml.rels',
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>`
   )
   zip.file('xl/styles.xml', styles)
   zip.file('xl/worksheets/sheet1.xml', worksheet(input))
   return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
}
