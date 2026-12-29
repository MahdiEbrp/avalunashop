/**
 * Word-boundary excerpt: cut at the last space before the limit and add an
 * ellipsis, so a card never ends mid-word («تا پاهایت…» was a line-clamp
 * cutting through «پاهایتان»). Short text returns untouched.
 */
export function excerptOf(
   text: string | null | undefined,
   maxLength = 140
): string | null {
   const value = text?.trim()
   if (!value) return null
   if (value.length <= maxLength) return value
   const head = value.slice(0, maxLength)
   const lastSpace = head.lastIndexOf(' ')
   const cut = lastSpace > maxLength / 2 ? head.slice(0, lastSpace) : head
   return `${cut.trimEnd()}…`
}
