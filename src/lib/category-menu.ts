import type { StorefrontCategoryNode } from '@/lib/storefront-category-tree'
import { z } from 'zod'

export const categoryMenuSchema = z
   .array(
      z
         .object({
            categoryId: z.string().min(1).max(191),
            showInMenu: z.boolean(),
            sortOrder: z.number().int().min(0).max(100_000),
         })
         .strict()
   )
   .max(500)
   .superRefine((rows, ctx) => {
      if (new Set(rows.map((row) => row.categoryId)).size !== rows.length)
         ctx.addIssue({ code: 'custom', message: 'DUPLICATE_CATEGORY' })
   })
export type CategoryMenuSetting = z.infer<typeof categoryMenuSchema>[number]

/** Menu-only pruning. Hiding a branch hides its descendants in navigation;
 * never promote them to roots or alter catalog counts/filter eligibility. */
export function applyCategoryMenu<T extends StorefrontCategoryNode>(
   tree: T[],
   settings: readonly CategoryMenuSetting[]
): T[] {
   const overrides = new Map(settings.map((row) => [row.categoryId, row]))
   const visit = <N extends StorefrontCategoryNode>(nodes: N[]): N[] =>
      nodes
         .filter((node) => overrides.get(node.id)?.showInMenu !== false)
         .toSorted(
            (a, b) =>
               (overrides.get(a.id)?.sortOrder ?? a.sortOrder) -
               (overrides.get(b.id)?.sortOrder ?? b.sortOrder)
         )
         .map((node) => ({ ...node, children: visit(node.children) }))
   return visit(tree)
}
