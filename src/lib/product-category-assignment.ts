import prisma from '@/lib/prisma'

const MULTIPLE_CATEGORIES_THRESHOLD = 2

/** Keep independent branches, but never store a selected ancestor alongside a
 * selected descendant. A corrupt cyclic chain is left intact, not erased. */
export function deepestCategoryIds(
   ids: readonly string[],
   categories: readonly { id: string; parentId: string | null }[]
): string[] {
   const unique = [...new Set(ids)]
   const parents = new Map(categories.map((row) => [row.id, row.parentId]))
   const redundant = new Set<string>()
   for (const id of unique) {
      const ancestors: string[] = []
      const seen = new Set([id])
      let parent = parents.get(id)
      while (parent && !seen.has(parent)) {
         ancestors.push(parent)
         seen.add(parent)
         parent = parents.get(parent)
      }
      // Do not guess a deepest member when the underlying hierarchy loops.
      if (parent) continue
      for (const ancestor of ancestors) redundant.add(ancestor)
   }
   return unique.filter((id) => !redundant.has(id))
}

/**
 * Every category title a product belongs to, for the storefront spec table.
 *
 * Storage keeps only the deepest selected category per branch (above), so
 * rendering the stored rows alone shows one category where the admin ticked
 * «جوراب» and «جوراب زنانه» — the ancestor they selected silently vanished.
 * Expanding each stored category to its root→leaf path shows all of them,
 * de-duplicated across branches. A corrupt cyclic chain stops at the repeat
 * instead of hanging, and an assigned id missing from `categories` still
 * contributes its own title.
 */
export function categorySpecTitles(
   assigned: readonly { id: string; title: string }[],
   categories: readonly {
      id: string
      title: string
      parentId: string | null
   }[]
): string[] {
   const byId = new Map(categories.map((row) => [row.id, row]))
   const titles: string[] = []
   const seenTitles = new Set<string>()
   for (const category of assigned) {
      const path: string[] = []
      const seen = new Set<string>()
      let current:
         { id: string; title: string; parentId: string | null } | undefined =
         byId.get(category.id) ?? { ...category, parentId: null }
      while (current && !seen.has(current.id)) {
         seen.add(current.id)
         path.unshift(current.title)
         current = current.parentId ? byId.get(current.parentId) : undefined
      }
      for (const title of path) {
         if (seenTitles.has(title)) continue
         seenTitles.add(title)
         titles.push(title)
      }
   }
   return titles
}

/** Relations must be existence-validated before calling. A complete parent map
 * handles selected ancestors separated by unselected intermediate categories. */
export async function normalizeProductCategoryIds(ids: readonly string[]) {
   const unique = [...new Set(ids)]
   if (unique.length < MULTIPLE_CATEGORIES_THRESHOLD) return unique
   const categories = await prisma.category.findMany({
      select: { id: true, parentId: true },
   })
   return deepestCategoryIds(unique, categories)
}
