/**
 * One-line delivery address without repeated place names.
 *
 * Province, city and the free-text address routinely repeat each other —
 * a Tehran order stores province «تهران», city «تهران» and an address that
 * itself starts «تهران، خیابان ولیعصر…», which rendered as the triple
 * «تهران، تهران، تهران، …». Identical parts (and a leading duplicate
 * segment inside the free text) collapse to one.
 */
const normalize = (value: string) =>
   value
      .replaceAll(/[\u200C\s]+/g, ' ')
      .replaceAll('ي', 'ی')
      .replaceAll('ك', 'ک')
      .trim()

export function formatAddressLine(parts: {
   province?: string | null
   city?: string | null
   address?: string | null
}): string {
   const seen = new Set<string>()
   const out: string[] = []

   for (const raw of [parts.province, parts.city]) {
      const part = raw?.trim()
      if (!part) continue
      const key = normalize(part)
      if (seen.has(key)) continue
      seen.add(key)
      out.push(part)
   }

   let address = parts.address?.trim() ?? ''
   /* Strip leading segments of the free text that repeat a place already
      shown («تهران، خیابان…» after province/city تهران). */
   for (;;) {
      const separator = address.search(/[،,]/)
      if (separator <= 0) break
      if (!seen.has(normalize(address.slice(0, separator)))) break
      address = address.slice(separator + 1).trim()
   }
   if (address && !seen.has(normalize(address))) out.push(address)

   return out.join('، ')
}
