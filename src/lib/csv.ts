/** Escape one CSV cell and neutralize spreadsheet formula prefixes in text. */
export function csvCell(
   value: string | number | boolean | null | undefined
): string {
   const text = value === null || value === undefined ? '' : String(value)
   const safeText =
      typeof value === 'string' && /^[\s]*[=+@\-]/.test(text)
         ? `'${text}`
         : text

   return /[",\n\r]/.test(safeText)
      ? `"${safeText.replaceAll('"', '""')}"`
      : safeText
}
