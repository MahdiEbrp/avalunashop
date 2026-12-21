const CURRENT_PAGE_ARIA = 'page' as const
const CONTRACT_FACETS = 'facets' as const
const CONTRACT_ATTR = 'attr.' as const
const CONTRACT_MIN = 'min_' as const
const CONTRACT_MAX = 'max_' as const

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
         key === CURRENT_PAGE_ARIA ||
         key === CONTRACT_FACETS ||
         key.startsWith(CONTRACT_ATTR) ||
         key.startsWith(CONTRACT_MIN) ||
         key.startsWith(CONTRACT_MAX)
      )
         next.delete(key)
   }
   return next
}
