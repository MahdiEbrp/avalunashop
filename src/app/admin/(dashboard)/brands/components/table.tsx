'use client'

import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Button } from '@/components/admin/ui/button'
import { BrandMark } from '@/components/brand-mark'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { PencilIcon, SearchXIcon, TagIcon, XIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_BRANDS = 'adminBrands' as const
const VIEW_ACTION = 'viewAction' as const
const BRANDS_EMPTY_TITLE = 'brandsEmptyTitle' as const
const BRANDS_FRESH_TITLE = 'brandsFreshTitle' as const
const BRANDS_EMPTY_DESCRIPTION = 'brandsEmptyDescription' as const
const BRANDS_FRESH_DESCRIPTION = 'brandsFreshDescription' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const BRANDS_EMPTY_CLEAR = 'brandsEmptyClear' as const
const COL_TITLE = 'colTitle' as const
const COL_PRODUCTS = 'colProducts' as const
const COL_ACTIONS = 'colActions' as const
const PRODUCTS_COUNT = 'productsCount' as const

export interface BrandColumn {
   id: string
   title: string
   products: number
   logo?: string | null
}

const brandsT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_BRANDS,
})

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

interface BrandTableProps {
   data: BrandColumn[]
   /**
    * Distinguishes «store has no brands yet» from «filters matched nothing»
    * so the empty state can offer the right recovery.
    */
   hasActiveFilters?: boolean
}

function RowActions({ id }: Readonly<{ id: string }>) {
   const formatAdminBrandsId = () => {
      const formatted = `/admin/brands/${id}` as const
      return formatted
   }
   return (
      <Button
         size="icon"
         variant="ghost"
         className="shrink-0 text-muted-foreground hover:text-foreground"
         asChild
      >
         <Link
            href={formatAdminBrandsId()}
            aria-label={brandsT(VIEW_ACTION)}
            title={brandsT(VIEW_ACTION)}
         >
            <PencilIcon className="h-4 w-4" aria-hidden="true" />
         </Link>
      </Button>
   )
}

function AdminTableEmptyState({
   hasActiveFilters,
}: Readonly<{ hasActiveFilters: boolean }>) {
   return (
      <AdminEmptyState
         icon={hasActiveFilters ? SearchXIcon : TagIcon}
         title={
            hasActiveFilters
               ? brandsT(BRANDS_EMPTY_TITLE)
               : brandsT(BRANDS_FRESH_TITLE)
         }
         description={
            hasActiveFilters
               ? brandsT(BRANDS_EMPTY_DESCRIPTION)
               : brandsT(BRANDS_FRESH_DESCRIPTION)
         }
         variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
         action={
            hasActiveFilters ? (
               <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/brands">
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {brandsT(BRANDS_EMPTY_CLEAR)}
                  </Link>
               </Button>
            ) : undefined
         }
      />
   )
}
export function BrandTable({
   data,
   hasActiveFilters = false,
}: Readonly<BrandTableProps>) {
   if (data.length === 0) {
      return <AdminTableEmptyState hasActiveFilters={hasActiveFilters} />
   }

   return (
      <>
         {/* Desktop / tablet table */}
         <div className="bg-card hidden max-w-full min-w-0 overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-160 text-sm">
               <thead className="bg-secondary/50">
                  <tr>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {brandsT(COL_TITLE)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {brandsT(COL_PRODUCTS)}
                     </th>
                     <th
                        scope="col"
                        className="sticky end-0 z-10 w-20 min-w-20 border-s border-border bg-secondary px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {brandsT(COL_ACTIONS)}
                     </th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {data.map((item) => (
                     <tr
                        key={item.id}
                        className="group align-middle transition-colors hover:bg-muted/40"
                     >
                        <td className="max-w-64 px-3 py-2 font-semibold">
                           <span className="flex min-w-0 items-center gap-2.5">
                              <BrandMark title={item.title} logo={item.logo} />
                              <span className="truncate" title={item.title}>
                                 {item.title}
                              </span>
                           </span>
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                           {nf.format(item.products)}
                        </td>
                        <td className="sticky end-0 z-10 w-20 min-w-20 border-s border-border bg-card group-hover:bg-secondary px-3 py-2">
                           <RowActions id={item.id} />
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>

         {/* Mobile cards */}
         <ul className="grid grid-cols-1 gap-2 md:hidden">
            {data.map((item) => (
               <li
                  key={item.id}
                  className="flex min-w-0 items-start gap-3 rounded-lg border border-border bg-card p-3"
               >
                  <BrandMark title={item.title} logo={item.logo} />
                  <div className="min-w-0 flex-1">
                     <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold">
                           {item.title}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-2xs tabular-nums text-muted-foreground">
                           {brandsT(PRODUCTS_COUNT, {
                              count: nf.format(item.products),
                           })}
                        </span>
                     </div>
                  </div>
                  <RowActions id={item.id} />
               </li>
            ))}
         </ul>
      </>
   )
}
