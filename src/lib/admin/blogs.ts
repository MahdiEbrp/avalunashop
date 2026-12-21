const SLICE_BOUND_120 = 120
const CASE_INSENSITIVE = 'insensitive' as const

export function parseBlogsQuery(params: { q?: string }) {
   return params.q?.trim().slice(0, SLICE_BOUND_120) ?? ''
}

/** Shared search semantics for the list and its export. */
export function buildBlogWhere(query: string) {
   return query
      ? {
           OR: [
              { title: { contains: query, mode: CASE_INSENSITIVE } },
              { slug: { contains: query, mode: CASE_INSENSITIVE } },
           ],
        }
      : {}
}
