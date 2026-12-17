/** Stable ids for new links; legacy single-title bookmarks remain accepted.
 * Unknown selections are retained as non-matching sentinels, never widened. */
export function parseBrandSelection(raw: unknown): string[] {
   const parts = Array.isArray(raw) ? raw : [raw]
   return [
      ...new Set(
         parts
            .flatMap((value) =>
               typeof value === 'string' ? value.split(',') : []
            )
            .map((value) => value.trim())
            .filter((value) => value.length > 0 && value.length <= 120)
      ),
   ].slice(0, 20)
}

export function resolveBrandSelection(
   values: readonly string[],
   brands: readonly { id: string; title: string }[]
) {
   return values.map(
      (value) =>
         (
            brands.find((brand) => brand.id === value) ??
            brands.find((brand) => brand.title === value)
         )?.id ?? ''
   )
}
