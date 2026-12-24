import JSZip from 'jszip'

const PAIR_COUNT_2 = 2

const REPLACEMENT_CHARACTER = '\uFFFD' as const
const QUERY_PARAM_SEPARATOR = '&' as const
const AMP_REPLACE_ALL_AMP = '&amp;' as const
const XML_LT = '<' as const
const LT_REPLACE_ALL_LT = '&lt;' as const
const XML_GT = '>' as const
const GT_REPLACE_ALL_GT = '&gt;' as const
const DOUBLE_QUOTE = '"' as const
const QUOT = '&quot;' as const
const SINGLE_QUOTE = "'" as const
const APOS = '&apos;' as const
const LIMIT_26 = 26
const LIMIT_65 = 65
const INVALID_XLSX_NUMBER_2 = 'INVALID_XLSX_NUMBER' as const
const LIMIT_31 = 31
const INVALID_XLSX_SHEET_NAME_2 = 'INVALID_XLSX_SHEET_NAME' as const
const LIMIT_50 = 50
const LIMIT_12 = 12
const PAIR_COUNT = 2
const XLSX_COLUMN_COUNT_MISMATCH_2 = 'XLSX_COLUMN_COUNT_MISMATCH' as const
const TEXT_COLUMNS_INDEX_KIND = 'text' as const
const LIMIT_5000 = 5000
const XLSX_ROW_LIMIT_2 = 'XLSX_ROW_LIMIT' as const
const CONTENT_TYPES_XML = '[Content_Types].xml' as const
const RELS_RELS = '_rels/.rels' as const
const XL_WORKBOOK_XML = 'xl/workbook.xml' as const
const XL_RELS_WORKBOOK_XML_RELS = 'xl/_rels/workbook.xml.rels' as const
const XL_STYLES_XML = 'xl/styles.xml' as const
const XL_WORKSHEETS_SHEET1_XML = 'xl/worksheets/sheet1.xml' as const
const UINT8ARRAY = 'uint8array' as const
const DEFLATE_2 = 'DEFLATE' as const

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
         REPLACEMENT_CHARACTER
      )
      .replaceAll(QUERY_PARAM_SEPARATOR, AMP_REPLACE_ALL_AMP)
      .replaceAll(XML_LT, LT_REPLACE_ALL_LT)
      .replaceAll(XML_GT, GT_REPLACE_ALL_GT)
      .replaceAll(DOUBLE_QUOTE, QUOT)
      .replaceAll(SINGLE_QUOTE, APOS)
}

function columnName(index: number): string {
   let name = ''
   for (let n = index + 1; n > 0; n = Math.floor((n - 1) / LIMIT_26)) {
      name = String.fromCodePoint(LIMIT_65 + ((n - 1) % LIMIT_26)) + name
   }
   return name
}

function cell(
   value: string | number | boolean,
   reference: string,
   style: number
): string {
   if (typeof value === 'string') {
      const formatCRReferenceSStyleTInlineStrIsTXmlSpac = () => {
         const formatted =
            `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>` as const
         return formatted
      }
      return formatCRReferenceSStyleTInlineStrIsTXmlSpac()
   }
   if (typeof value === 'boolean') {
      const formatCRReferenceSStyleTBVValue_1_0VC = () => {
         const formatted =
            `<c r="${reference}" s="${style}" t="b"><v>${value ? 1 : 0}</v></c>` as const
         return formatted
      }
      return formatCRReferenceSStyleTBVValue_1_0VC()
   }
   // A non-finite number is not a valid OOXML numeric cell.
   if (!Number.isFinite(value)) throw new Error(INVALID_XLSX_NUMBER_2)
   const formatCRReferenceSStyleTNVValueVC = () => {
      const formatted =
         `<c r="${reference}" s="${style}" t="n"><v>${value}</v></c>` as const
      return formatted
   }
   return formatCRReferenceSStyleTNVValueVC()
}

function worksheet({ sheetName, columns, rows }: XlsxInput): string {
   if (
      !sheetName ||
      sheetName.length > LIMIT_31 ||
      /[\\/*?:\[\]]/.test(sheetName)
   ) {
      throw new Error(INVALID_XLSX_SHEET_NAME_2)
   }
   const widths = columns.map((column, index) =>
      Math.min(
         LIMIT_50,
         Math.max(
            LIMIT_12,
            column.header.length + PAIR_COUNT,
            ...rows.map((row) => String(row[index] ?? '').length + PAIR_COUNT)
         )
      )
   )
   const cols = widths
      .map((width, index) => {
         const formatColMinIndex_1MaxIndex_1WidthWidthCustomW = () => {
            const formatted =
               `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>` as const
            return formatted
         }
         return formatColMinIndex_1MaxIndex_1WidthWidthCustomW()
      })
      .join('')
   const header = columns
      .map((column, index) => {
         const formatColumnNameIndex_1 = () => {
            const formatted = `${columnName(index)}1` as const
            return formatted
         }
         return cell(column.header, formatColumnNameIndex_1(), PAIR_COUNT)
      })
      .join('')
   const data = rows.map((row, rowIndex) => {
      if (row.length !== columns.length)
         throw new Error(XLSX_COLUMN_COUNT_MISMATCH_2)
      const cells = row
         .map((value, index) =>
            cell(
               value,
               `${columnName(index)}${rowIndex + PAIR_COUNT}`,
               columns[index].kind === TEXT_COLUMNS_INDEX_KIND ? 1 : 0
            )
         )
         .join('')
      const formatRowRRowIndex_2CellsRow = () => {
         const formatted =
            `<row r="${rowIndex + PAIR_COUNT_2}">${cells}</row>` as const
         return formatted
      }
      return formatRowRRowIndex_2CellsRow()
   })
   // OOXML sheet views keep the first row frozen and the sheet right-to-left.
   const formatXmlWorksheetXmlnsMainSheetViewsSheetView_ = () => {
      const formatted =
         `${XML}<worksheet xmlns="${MAIN}"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><cols>${cols}</cols><sheetData><row r="1">${header}</row>${data.join('')}</sheetData></worksheet>` as const
      return formatted
   }
   return formatXmlWorksheetXmlnsMainSheetViewsSheetView_()
}

/** Style 0: right-aligned value; 1: text format (@); 2: bold heading. */
const styles = `${XML}<styleSheet xmlns="${MAIN}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right"/></xf><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="right"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`

export async function buildXlsx(input: XlsxInput): Promise<Uint8Array> {
   if (input.rows.length > LIMIT_5000) throw new Error(XLSX_ROW_LIMIT_2)
   const zip = new JSZip()
   const formatXmlTypesXmlnsHttpSchemasOpenxmlformatsOrg_ =
      `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>` as const
   zip.file(CONTENT_TYPES_XML, formatXmlTypesXmlnsHttpSchemasOpenxmlformatsOrg_)
   const formatXmlRelationshipsXmlnsHttpSchemasOpenxmlform =
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>` as const
   zip.file(RELS_RELS, formatXmlRelationshipsXmlnsHttpSchemasOpenxmlform)
   const formatXmlWorkbookXmlnsMainXmlnsRRelBookViewsW = () => {
      const formatted =
         `${XML}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets><sheet name="${escapeXml(input.sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>` as const
      return formatted
   }
   zip.file(XL_WORKBOOK_XML, formatXmlWorkbookXmlnsMainXmlnsRRelBookViewsW())
   const formatXmlRelationshipsXmlnsHttpSchemasOpenxmlform_2 =
      `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/></Relationships>` as const
   zip.file(
      XL_RELS_WORKBOOK_XML_RELS,
      formatXmlRelationshipsXmlnsHttpSchemasOpenxmlform_2
   )
   zip.file(XL_STYLES_XML, styles)
   zip.file(XL_WORKSHEETS_SHEET1_XML, worksheet(input))
   return zip.generateAsync({ type: UINT8ARRAY, compression: DEFLATE_2 })
}
