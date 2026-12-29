import { collectSubtreeIds } from '@/lib/category-tree'

const PRODUCTS_QUERY_PREFIX = '/products?'

export interface StorefrontCategory {
   iconName?: import('@/lib/content-schema').ContentIconName
   id: string
   title: string
   description?: string | null
   image?: string | null
   seoTitle?: string | null
   seoDescription?: string | null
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
 * its parent's and not the generic shop title with its «زیورآلات، کیف…»
 * subtitle. Landing on «جوراب» under «مد و پوشاک» (or «فروشگاه اکسسوری»)
 * reads as if the category link went nowhere. Ancestors are returned only
 * for the breadcrumb, root first; they never supply the heading or subtitle.
 * `description` is the selected category's own text when it has one; the
 * caller derives a subtitle from the selected title otherwise, and no (or an
 * unknown) selection keeps the generic heading entirely.
 */
export function listingHeading(
   categories: readonly {
      id: string
      title: string
      description?: string | null
      image?: string | null
      seoTitle?: string | null
      seoDescription?: string | null
      parentId?: string | null
   }[],
   categoryId: string | undefined,
   fallbackTitle: string
): {
   title: string
   description: string | null
   /** Search-result overrides; the visible heading never uses them. */
   seoTitle: string | null
   seoDescription: string | null
   image: string | null
   isCategory: boolean
   ancestors: { id: string; title: string }[]
} {
   const byId = new Map(categories.map((item) => [item.id, item]))
   const category = categoryId ? byId.get(categoryId) : undefined
   if (!category) {
      return {
         title: fallbackTitle,
         description: null,
         seoTitle: null,
         seoDescription: null,
         image: null,
         isCategory: false,
         ancestors: [],
      }
   }
   const ancestors: { id: string; title: string }[] = []
   const seen = new Set([category.id])
   let parentId = category.parentId
   while (parentId && !seen.has(parentId)) {
      seen.add(parentId)
      const parent = byId.get(parentId)
      if (!parent) break
      ancestors.unshift({ id: parent.id, title: parent.title })
      parentId = parent.parentId
   }
   const description = category.description?.trim()
   return {
      title: category.title,
      description: description || null,
      seoTitle: category.seoTitle?.trim() || null,
      seoDescription: category.seoDescription?.trim() || null,
      image: category.image ?? null,
      isCategory: true,
      ancestors,
   }
}

export function categoryHref(id: string): string {
   return `${PRODUCTS_QUERY_PREFIX}${new URLSearchParams({ category: id }).toString()}`
}
