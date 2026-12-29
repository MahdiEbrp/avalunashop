import { textSearchOr } from '@/lib/admin/search'

const MAX_BLOG_SEARCH_LENGTH = 120
const DRAFT = 'draft' as const
const SCHEDULED = 'scheduled' as const
const PUBLISHED = 'published' as const
const BLOG_STATUSES = [DRAFT, SCHEDULED, PUBLISHED] as const
const TITLE = 'title' as const
const SLUG = 'slug' as const

export type BlogStatusFilter = 'draft' | 'scheduled' | 'published'

export function parseBlogsQuery(params: { q?: string }) {
   return params.q?.trim().slice(0, MAX_BLOG_SEARCH_LENGTH) ?? ''
}

export function parseBlogStatus(params: {
   status?: string
}): BlogStatusFilter | undefined {
   return BLOG_STATUSES.includes(params.status as BlogStatusFilter)
      ? (params.status as BlogStatusFilter)
      : undefined
}

/**
 * Shared search semantics for the list and its export. The status filter
 * mirrors `blogPublicationLabel`: draft is unpublished, scheduled is
 * published with a future `publishedAt`, published is the rest. Search and
 * status each carry an `OR`, so they are joined with `AND` rather than
 * overwriting one another.
 */
export function buildBlogWhere(
   query: string,
   status?: BlogStatusFilter,
   now: Date = new Date()
) {
   const clauses = [
      ...(query ? [{ OR: textSearchOr([TITLE, SLUG], query) }] : []),
      ...(status === DRAFT ? [{ isPublished: false }] : []),
      ...(status === SCHEDULED
         ? [{ isPublished: true, publishedAt: { gt: now } }]
         : []),
      ...(status === PUBLISHED
         ? [
              {
                 isPublished: true,
                 OR: [{ publishedAt: null }, { publishedAt: { lte: now } }],
              },
           ]
         : []),
   ]
   return clauses.length > 0 ? { AND: clauses } : {}
}
