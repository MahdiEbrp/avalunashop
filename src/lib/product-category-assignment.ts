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
