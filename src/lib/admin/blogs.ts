export function parseBlogsQuery(params: { q?: string }) {
   return params.q?.trim().slice(0, 120) ?? ''
}

/** Shared search semantics for the list and its export. */
export function buildBlogWhere(query: string) {
   return query
      ? {
           OR: [
              { title: { contains: query, mode: 'insensitive' as const } },
              { slug: { contains: query, mode: 'insensitive' as const } },
           ],
        }
      : {}
}
