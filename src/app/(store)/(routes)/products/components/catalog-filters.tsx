import { CategoryLabel } from '@/components/layout/category-label'
import { categoryNavigationParams } from '@/lib/category-navigation'
import type { StorefrontCategoryNode } from '@/lib/storefront-category-tree'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { ChevronDownIcon, LayoutGridIcon, TagIcon } from 'lucide-react'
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
      <ul className="space-y-0.5 border-s border-border ps-2">
         {categories.map((category) => (
            <li key={category.id}>
               <Link
                  href={selectionHref(query, category.id)}
                  aria-current={selectedId === category.id ? PAGE : undefined}
                  className="flex min-h-10 items-center justify-between gap-2 rounded-xl px-2.5 text-sm transition-colors hover:bg-secondary aria-[current=page]:bg-accent aria-[current=page]:font-bold aria-[current=page]:text-accent-foreground"
               >
                  <CategoryLabel category={category} />
                  <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-2xs font-medium tabular-nums text-muted-foreground">
                     {category.productCount.toLocaleString(
                        PERSIAN_REGION_LOCALE
                     )}
                  </span>
               </Link>
               {category.children.length > 0 ? (
                  <details
                     open={containsSelection(category, selectedId)}
                     className="group/details"
                  >
                     <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 rounded-lg px-2.5 py-2 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
                        {runtimeT('textLine41')}
                        {category.title}
                        <ChevronDownIcon
                           className="ms-auto h-3.5 w-3.5 shrink-0 transition-transform group-open/details:rotate-180"
                           aria-hidden="true"
                        />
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
      <section aria-label={runtimeT('aria_labelLine88')} className="space-y-5">
         <div>
            <h2 className="mb-2.5 flex items-center gap-2 text-sm font-bold">
               <LayoutGridIcon
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
               />
               {categoryLabel}
            </h2>
            <Link
               href={selectionHref(query)}
               aria-current={selectedId ? undefined : PAGE}
               className="mb-1 flex min-h-10 items-center rounded-xl px-2.5 text-sm transition-colors hover:bg-secondary aria-[current=page]:bg-accent aria-[current=page]:font-bold aria-[current=page]:text-accent-foreground"
            >
               {allCategoriesLabel}
            </Link>
            <CategoryChoices
               categories={categories}
               query={query}
               selectedId={selectedId}
            />
            <p className="mt-2.5 text-xs leading-6 text-muted-foreground">
               {runtimeT('textLine104')}
            </p>
         </div>
         <div className="border-t border-border pt-5">
            <h2 className="mb-2.5 flex items-center gap-2 text-sm font-bold">
               <TagIcon
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
               />
               {brandLabel}
            </h2>
            <BrandChoices selected={brand} brands={brands} />
         </div>
         <div className="border-t border-border pt-5">
            <AvailableToggle initialData={isAvailable} />
         </div>
         <Link
            href="/products"
            className="flex min-h-11 items-center justify-center rounded-xl bg-secondary px-4 text-sm font-semibold text-secondary-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
         >
            {runtimeT('textLine116')}
         </Link>
      </section>
   )
}
