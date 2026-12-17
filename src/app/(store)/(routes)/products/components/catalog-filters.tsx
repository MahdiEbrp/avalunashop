import { CategoryLabel } from '@/components/layout/category-label'
import { categoryNavigationParams } from '@/lib/category-navigation'
import type { StorefrontCategoryNode } from '@/lib/storefront-category-tree'
import Link from 'next/link'

import { BrandChoices } from './brand-choices'
import { AvailableToggle } from './options'

function selectionHref(query: string, id?: string): string {
   const params = categoryNavigationParams(new URLSearchParams(query))
   params.delete('category')
   if (id) params.set('category', id)
   return params.size > 0 ? `/products?${params.toString()}` : '/products'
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
                  aria-current={selectedId === category.id ? 'page' : undefined}
                  className="flex min-h-10 items-center justify-between gap-2 rounded-lg px-2 text-sm hover:bg-secondary aria-[current=page]:bg-secondary aria-[current=page]:font-bold"
               >
                  <CategoryLabel category={category} />
                  <span className="text-xs tabular-nums text-muted-foreground">
                     {category.productCount.toLocaleString('fa-IR')}
                  </span>
               </Link>
               {category.children.length > 0 ? (
                  <details open={containsSelection(category, selectedId)}>
                     <summary className="min-h-9 cursor-pointer px-2 py-2 text-xs text-muted-foreground">
                        زیردسته‌های {category.title}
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
         aria-label="فیلترهای دسته و برند"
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
               تعداد کالاهای هر شاخه با سایر فیلترهای انتخاب‌شده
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
            پاک‌کردن همهٔ فیلترها
         </Link>
      </section>
   )
}
