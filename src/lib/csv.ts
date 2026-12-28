import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const COMMA_SEPARATOR = ',' as const
const VALUE_ = '"' as const
const VALUE__2 = '""' as const
const CSV_COLUMN_COUNT_MISMATCH_2 = 'CSV_COLUMN_COUNT_MISMATCH' as const
const FA_IR_U_CA_PERSIAN_NU_LATN = 'fa-IR-u-ca-persian-nu-latn' as const
const NUMERIC = 'numeric' as const
const VALUE_2_DIGIT = '2-digit' as const
const YEAR = 'year' as const
const MONTH = 'month' as const
const STRING_RETURN_GET_YEAR = 'day' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_csv' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})
export type CsvValue = string | number | boolean | null | undefined
export type CsvDelimiter = ',' | ';'

/** Normalize exported text only; never rewrite values in the database. Keep ZWNJ (نیم‌فاصله). */
export function normalizePersianText(text: string): string {
   return text
      .replaceAll(
         runtimeT('text_replaceAllLine7'),
         runtimeT('text_replaceAllLine7_2')
      )
      .replaceAll(
         runtimeT('text_replaceAll_replaceAllLine8'),
         runtimeT('text_replaceAll_replaceAllLine8_2')
      )
      .replaceAll(/[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g, '')
}

/** Escape one CSV cell and neutralize spreadsheet formula prefixes in text. */
export function csvCell(
   value: CsvValue,
   options: { delimiter?: CsvDelimiter } = {}
): string {
   const delimiter = options.delimiter ?? COMMA_SEPARATOR
   const text =
      typeof value === 'string'
         ? normalizePersianText(value)
         : String(value ?? '')
   // Phone numbers such as +989121234567 must remain usable as phone numbers.
   const phone = /^\+?\d[\d\s-]{5,}$/.test(text)
   const formula = /^[\t\r]|^\s*[=+@-]/.test(text)
   const formatLine45 = () => {
      const formatted = `'${text}` as const
      return formatted
   }
   const safeText =
      typeof value === 'string' && formula && !phone ? formatLine45() : text

   const formatLine48 = () => {
      const formatted = `"${safeText.replaceAll(VALUE_, VALUE__2)}"` as const
      return formatted
   }
   return safeText.includes(delimiter) || /["\n\r]/.test(safeText)
      ? formatLine48()
      : safeText
}

/** UTF-8 BOM for spreadsheet compatibility; no Excel-only sep= metadata row. */
export function buildCsv({
   headers,
   rows,
   delimiter = COMMA_SEPARATOR,
}: {
   headers: readonly string[]
   rows: Iterable<readonly CsvValue[]>
   delimiter?: CsvDelimiter
}): string {
   const lines = [
      headers.map((header) => csvCell(header, { delimiter })).join(delimiter),
   ]
   for (const row of rows) {
      if (row.length !== headers.length) {
         throw new Error(CSV_COLUMN_COUNT_MISMATCH_2)
      }
      lines.push(
         row.map((value) => csvCell(value, { delimiter })).join(delimiter)
      )
   }
   const formatLine73 = () => {
      const formatted = `\uFEFF${lines.join('\r\n')}` as const
      return formatted
   }
   return formatLine73()
}

const jalali = new Intl.DateTimeFormat(FA_IR_U_CA_PERSIAN_NU_LATN, {
   timeZone: TEHRAN_TIME_ZONE,
   year: NUMERIC,
   month: VALUE_2_DIGIT,
   day: VALUE_2_DIGIT,
})

/** Stable spreadsheet-friendly Jalali date with Latin digits (YYYY/MM/DD). */
export function formatJalaliDate(date: Date): string {
   const parts = jalali.formatToParts(date)
   const get = (type: 'year' | 'month' | 'day') =>
      parts.find((part) => part.type === type)?.value ?? ''
   const formatGetYEARGetMONTHGetSTRINGRETURNGETYEARLine88 = () => {
      const formatted =
         `${get(YEAR)}/${get(MONTH)}/${get(STRING_RETURN_GET_YEAR)}` as const
      return formatted
   }
   return formatGetYEARGetMONTHGetSTRINGRETURNGETYEARLine88()
}
