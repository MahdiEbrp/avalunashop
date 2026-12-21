import { CategoryLabel } from '@/components/layout/category-label'
import { categoryNavigationParams } from '@/lib/category-navigation'
import type { StorefrontCategoryNode } from '@/lib/storefront-category-tree'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import Link from 'next/link'

import { BrandChoices } from './brand-choices'
import { AvailableToggle } from './options'

const CATEGORY = 'category' as const
const PRODUCTS = '/products' as const
const PAGE = 'page' as const
const PERSIAN_REGION_LOCALE = 'fa-IR' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_products_components_catalog_filters' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

function selectionHref(query: string, id?: string): string {
   const params = categoryNavigationParams(new URLSearchParams(query))
   params.delete(CATEGORY)
   if (id) params.set(CATEGORY, id)
   const formatProductsLine25 = () => {
      const formatted = `/products?${params.toString()}` as const
      return formatted
   }
   return params.size > 0 ? formatProductsLine25() : PRODUCTS
}

function CategoryChoices({
   categories,
   query,
   selectedId,
}: Readonly<{
   categories: StorefrontCategoryNode[]
   query: string
   selectedId?: string
}>) {
   return (
      <ul className="space-y-1 border-s border-border ps-2">
         {categories.map((category) => (
            <li key={category.id}>
               <Link
                  href={selectionHref(query, category.id)}
                  aria-current={selectedId === category.id ? PAGE : undefined}
                  className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-secondary aria-[current=page]:bg-secondary aria-[current=page]:font-bold"
               >
                  <CategoryLabel category={category} />
                  <span className="text-xs tabular-nums text-muted-foreground">
                     {category.productCount.toLocaleString(
                        PERSIAN_REGION_LOCALE
                     )}
                  </span>
               </Link>
               {category.children.length > 0 ? (
                  <details open={containsSelection(category, selectedId)}>
                     <summary className="min-h-9 cursor-pointer px-2 py-2 text-xs text-muted-foreground">
                        {runtimeT('textLine41')}
                        {category.title}
                     </summary>
                     <CategoryChoices
                        categories={category.children}
                        query={query}
                        selectedId={selectedId}
                     />
                  </details>
               ) : null}
            </li>
         ))}
      </ul>
   )
}

function containsSelection(
   category: StorefrontCategoryNode,
   id?: string
): boolean {
   if (category.id === id) return true
   return category.children.some((child) => containsSelection(child, id))
}

export function CatalogFilters({
   categories,
   selectedId,
   categoryLabel,
   allCategoriesLabel,
   brandLabel,
   brands,
   brand,
   isAvailable,
   query,
}: Readonly<{
   categories: StorefrontCategoryNode[]
   selectedId?: string
   categoryLabel: string
   allCategoriesLabel: string
   brandLabel: string
   brands: { id: string; title: string; productCount?: number }[]
   brand?: string
   isAvailable?: string
   query: string
}>) {
   return (
      <section
         aria-label={runtimeT('aria_labelLine88')}
         className="mb-5 space-y-4 rounded-2xl border border-border bg-card p-4"
      >
         <div>
            <h2 className="mb-2 text-sm font-semibold">{categoryLabel}</h2>
            <Link
               href={selectionHref(query)}
               className="mb-2 inline-flex min-h-10 items-center text-xs text-muted-foreground hover:text-foreground"
            >
               {allCategoriesLabel}
            </Link>
            <CategoryChoices
               categories={categories}
               query={query}
               selectedId={selectedId}
            />
            <p className="mt-2 text-xs text-muted-foreground">
               {runtimeT('textLine104')}
            </p>
         </div>
         <div>
            <h2 className="mb-2 text-sm font-semibold">{brandLabel}</h2>
            <BrandChoices selected={brand} brands={brands} />
         </div>
         <AvailableToggle initialData={isAvailable} />
         <Link
            href="/products"
            className="inline-flex min-h-10 items-center text-xs text-muted-foreground hover:text-foreground"
         >
            {runtimeT('textLine116')}
         </Link>
      </section>
   )
}
