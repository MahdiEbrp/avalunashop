import { collectSubtreeIds } from '@/lib/category-tree'

const PRODUCTS_QUERY_PREFIX = '/products?'

export interface StorefrontCategory {
   iconName?: import('@/lib/content-schema').ContentIconName
   id: string
   title: string
   description?: string | null
   image?: string | null
   parentId: string | null
   sortOrder: number
   productCount: number
}

export interface StorefrontCategoryNode extends StorefrontCategory {
   children: StorefrontCategoryNode[]
}

export function storefrontCategoryTree<T extends StorefrontCategory>(
   categories: T[]
): (T & { children: StorefrontCategoryNode[] })[] {
   const byId = new Map(
      categories.map((category) => [
         category.id,
         { ...category, children: [] as StorefrontCategoryNode[] },
      ])
   )
   const roots: (T & { children: StorefrontCategoryNode[] })[] = []
   for (const node of byId.values()) {
      if (node.parentId === null) roots.push(node)
      else byId.get(node.parentId)?.children.push(node)
   }
   return roots
}

/** New URLs use ids; incoming title links remain valid. An unknown selection
 * must match nothing, never silently remove the customer's filter.
 */
export function resolveStorefrontCategory(
   categories: StorefrontCategory[],
   selection?: string
): { categoryId: string | undefined; subtreeIds: string[] | undefined } {
   if (!selection) return { categoryId: undefined, subtreeIds: undefined }
   const byId = categories.find((item) => item.id === selection)
   const titles = categories.filter((item) => item.title === selection)
   const category = byId ?? (titles.length === 1 ? titles[0] : undefined)
   return {
      categoryId: category?.id,
      subtreeIds: category
         ? [...collectSubtreeIds(categories, category.id)]
         : [],
   }
}

/**
 * The listing heading: the active category's own name and description, not
 * the generic shop title and its «زیورآلات، کیف…» subtitle. Landing on
 * «جوراب» under «فروشگاه اکسسوری» reads as if the category link went nowhere.
 * `description` is the category's own text when it has one; the caller
 * derives a category subtitle otherwise, and no (or an unknown) selection
 * keeps the generic heading entirely.
 */
export function listingHeading(
   categories: readonly {
      id: string
      title: string
      description?: string | null
   }[],
   categoryId: string | undefined,
   fallbackTitle: string
): { title: string; description: string | null; isCategory: boolean } {
   const category = categoryId
      ? categories.find((item) => item.id === categoryId)
      : undefined
   if (!category) {
      return { title: fallbackTitle, description: null, isCategory: false }
   }
   const description = category.description?.trim()
   return {
      title: category.title,
      description: description || null,
      isCategory: true,
   }
}

export function categoryHref(id: string): string {
   return `${PRODUCTS_QUERY_PREFIX}${new URLSearchParams({ category: id }).toString()}`
}
