const PERSIAN_LANGUAGE = 'fa' as const
const CATEGORY_BREADCRUMB_SEPARATOR = ' / ' as const

export interface CategoryNode {
   id: string
   title: string
   description: string | null
   image: string | null
   parentId: string | null
   sortOrder: number
   isActive: boolean
   productCount: number
   children: CategoryNode[]
}

export interface FlatCategory {
   id: string
   title: string
   description: string | null
   image: string | null
   parentId: string | null
   sortOrder: number
   isActive: boolean
   productCount: number
}

/** Builds a sorted tree from the flat list. Siblings sort by sortOrder, then title. */
export function buildCategoryTree(flat: FlatCategory[]): CategoryNode[] {
   const byId = new Map<string, CategoryNode>()
   for (const item of flat) {
      byId.set(item.id, { ...item, children: [] })
   }

   const roots: CategoryNode[] = []
   for (const node of byId.values()) {
      const parent = node.parentId ? byId.get(node.parentId) : undefined
      if (parent) {
         parent.children.push(node)
      } else {
         roots.push(node)
      }
   }

   const sortSiblings = (nodes: CategoryNode[]) => {
      nodes.sort(
         (a, b) =>
            a.sortOrder - b.sortOrder ||
            a.title.localeCompare(b.title, PERSIAN_LANGUAGE)
      )
      for (const node of nodes) sortSiblings(node.children)
   }
   sortSiblings(roots)
   return roots
}

/** Ids of `nodeId` and all of its descendants (depth-first). */
export function collectSubtreeIds(
   flat: Pick<FlatCategory, 'id' | 'parentId'>[],
   nodeId: string
): Set<string> {
   const childrenByParent = new Map<string, string[]>()
   for (const item of flat) {
      if (!item.parentId) continue
      const bucket = childrenByParent.get(item.parentId) ?? []
      bucket.push(item.id)
      childrenByParent.set(item.parentId, bucket)
   }
   const subtree = new Set<string>([nodeId])
   const stack = [nodeId]
   while (stack.length > 0) {
      const current = stack.pop()
      /* v8 ignore next -- the while guard above proves the stack is non-empty */
      if (current === undefined) break
      for (const child of childrenByParent.get(current) ?? []) {
         if (!subtree.has(child)) {
            subtree.add(child)
            stack.push(child)
         }
      }
   }
   return subtree
}

/**
 * «والد / فرزند» for every category, keyed by id.
 *
 * The attribute page shows a flat list of categories in its picker, and a
 * product tree repeats titles under different branches («لوازم جانبی» under
 * both «موبایل» and «لپ‌تاپ»). Rendering the bare title would make the two
 * indistinguishable, so each row carries its full path.
 *
 * A row whose ancestor chain loops — which the API already refuses to create,
 * but which a direct database edit could — stops at the repeat rather than
 * recursing forever.
 */
export function buildCategoryPaths(
   categories: { id: string; title: string; parentId: string | null }[]
): Map<string, string> {
   const byId = new Map(categories.map((category) => [category.id, category]))
   const paths = new Map<string, string>()

   for (const category of categories) {
      const segments: string[] = []
      const seen = new Set<string>()
      let current:
         { id: string; title: string; parentId: string | null } | undefined =
         category

      while (current && !seen.has(current.id)) {
         seen.add(current.id)
         segments.unshift(current.title)
         current = current.parentId ? byId.get(current.parentId) : undefined
      }

      paths.set(category.id, segments.join(CATEGORY_BREADCRUMB_SEPARATOR))
   }

   return paths
}

/**
 * Distinct product count per category, including descendants. A product
 * filed under two sibling categories counts once in their parent, and the
 * returned total counts it once overall — summing direct counts did both
 * wrong (parents read 0, totals double-counted).
 */
export function subtreeProductCounts(
   categories: {
      id: string
      parentId: string | null
      products: { id: string }[]
   }[]
): { counts: Map<string, number>; total: number } {
   const direct = new Map(
      categories.map((category) => [
         category.id,
         new Set(category.products?.map((product) => product.id)),
      ])
   )
   const childrenByParent = new Map<string, string[]>()
   for (const category of categories) {
      if (!category.parentId) continue
      const bucket = childrenByParent.get(category.parentId) ?? []
      bucket.push(category.id)
      childrenByParent.set(category.parentId, bucket)
   }
   const collected = new Map<string, Set<string>>()
   const collect = (id: string): Set<string> => {
      const cached = collected.get(id)
      if (cached) return cached
      const set = new Set(direct.get(id))
      /* Cache before recursing so a malformed parent cycle terminates. */
      collected.set(id, set)
      for (const childId of childrenByParent.get(id) ?? []) {
         for (const productId of collect(childId)) set.add(productId)
      }
      return set
   }
   const counts = new Map<string, number>()
   for (const category of categories) {
      counts.set(category.id, collect(category.id).size)
   }
   const total = new Set(
      categories.flatMap((category) =>
         (category.products ?? []).map((product) => product.id)
      )
   ).size
   return { counts, total }
}
