import { searchVariants } from '@/lib/search'

const INSENSITIVE = 'insensitive' as const

export interface ContainsFilter {
   contains: string
   mode: typeof INSENSITIVE
}

/**
 * Persian-aware `OR` clauses for an admin list search over plain text fields.
 *
 * The query is expanded with the same spelling variants the storefront and
 * the Ctrl-K palette use (Arabic ي/ك/ة, ZWNJ vs space, Persian/Arabic
 * digits), so «۰۹۱۲» finds a phone stored as `0912…` and a name typed on an
 * Arabic keyboard finds the Persian spelling. Stored text is never rewritten;
 * only the query grows.
 *
 * Returns `[]` for an empty query so callers can spread it conditionally.
 */
export function textSearchOr<F extends string>(
   fields: readonly F[],
   query: string | undefined
): Partial<Record<F, ContainsFilter>>[] {
   if (!query?.trim()) return []
   return searchVariants(query).flatMap((variant) =>
      fields.map(
         (field) =>
            ({
               [field]: { contains: variant, mode: INSENSITIVE },
            }) as Partial<Record<F, ContainsFilter>>
      )
   )
}

/** The spelling variants themselves, for nested-relation searches. */
export function queryVariants(query: string | undefined): string[] {
   return query?.trim() ? searchVariants(query) : []
}
