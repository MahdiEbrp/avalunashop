/** Category-dependent facet selections must not silently constrain a new
 * category. Preserve global search/brand/sort/availability and unrelated keys.
 * Pagination and expanded facet UI also belong to the previous result set.
 */
export function categoryNavigationParams(
   params: URLSearchParams
): URLSearchParams {
   const next = new URLSearchParams(params)
   for (const key of new Set(next.keys())) {
      if (
         key === 'page' ||
         key === 'facets' ||
         key.startsWith('attr.') ||
         key.startsWith('min_') ||
         key.startsWith('max_')
      )
         next.delete(key)
   }
   return next
}
