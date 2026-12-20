export type CsvValue = string | number | boolean | null | undefined
export type CsvDelimiter = ',' | ';'

/** Normalize exported text only; never rewrite values in the database. Keep ZWNJ (نیم‌فاصله). */
export function normalizePersianText(text: string): string {
   return text
      .replaceAll('ي', 'ی')
      .replaceAll('ك', 'ک')
      .replaceAll(/[\u202A-\u202E\u2066-\u2069\u200E\u200F]/g, '')
}

/** Escape one CSV cell and neutralize spreadsheet formula prefixes in text. */
export function csvCell(
   value: CsvValue,
   options: { delimiter?: CsvDelimiter } = {}
): string {
   const delimiter = options.delimiter ?? ','
   const text =
      typeof value === 'string'
         ? normalizePersianText(value)
         : String(value ?? '')
   // Phone numbers such as +989121234567 must remain usable as phone numbers.
   const phone = /^\+?\d[\d\s-]{5,}$/.test(text)
   const formula = /^[\t\r]|^\s*[=+@-]/.test(text)
   const safeText =
      typeof value === 'string' && formula && !phone ? `'${text}` : text

   return safeText.includes(delimiter) || /["\n\r]/.test(safeText)
      ? `"${safeText.replaceAll('"', '""')}"`
      : safeText
}

/** UTF-8 BOM for spreadsheet compatibility; no Excel-only sep= metadata row. */
export function buildCsv({
   headers,
   rows,
   delimiter = ',',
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
         throw new Error('CSV_COLUMN_COUNT_MISMATCH')
      }
      lines.push(
         row.map((value) => csvCell(value, { delimiter })).join(delimiter)
      )
   }
   return `\uFEFF${lines.join('\r\n')}`
}

const jalali = new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn', {
   timeZone: 'UTC',
   year: 'numeric',
   month: '2-digit',
   day: '2-digit',
})

/** Stable spreadsheet-friendly Jalali date with Latin digits (YYYY/MM/DD). */
export function formatJalaliDate(date: Date): string {
   const parts = jalali.formatToParts(date)
   const get = (type: 'year' | 'month' | 'day') =>
      parts.find((part) => part.type === type)?.value ?? ''
   return `${get('year')}/${get('month')}/${get('day')}`
}
