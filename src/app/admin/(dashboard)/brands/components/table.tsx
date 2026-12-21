'use client'

import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Button } from '@/components/admin/ui/button'
import messages from '@/message/fa.json'
import { PencilIcon, SearchXIcon, TagIcon, XIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'

export interface BrandColumn {
   id: string
   title: string
   products: number
}

const brandsT = createTranslator({
   locale: 'fa',
   messages,
   namespace: 'adminBrands',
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
   return (
      <Button
         size="icon"
         variant="ghost"
         className="shrink-0 text-muted-foreground hover:text-foreground"
         asChild
      >
         <Link
            href={`/admin/brands/${id}`}
            aria-label={brandsT('viewAction')}
            title={brandsT('viewAction')}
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
               ? brandsT('brandsEmptyTitle')
               : brandsT('brandsFreshTitle')
         }
         description={
            hasActiveFilters
               ? brandsT('brandsEmptyDescription')
               : brandsT('brandsFreshDescription')
         }
         variant={hasActiveFilters ? 'no-results' : 'no-data'}
         action={
            hasActiveFilters ? (
               <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/brands">
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {brandsT('brandsEmptyClear')}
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
         <div className="bg-card hidden overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-160 text-sm">
               <thead className="bg-secondary/50">
                  <tr>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {brandsT('colTitle')}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {brandsT('colProducts')}
                     </th>
                     <th
                        scope="col"
                        className="sticky end-0 z-10 w-24 min-w-24 border-s border-border bg-secondary px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {brandsT('colActions')}
                     </th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {data.map((item) => (
                     <tr
                        key={item.id}
                        className="group align-middle transition-colors hover:bg-muted/40"
                     >
                        <td className="px-3 py-2 font-semibold">
                           {item.title}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                           {nf.format(item.products)}
                        </td>
                        <td className="sticky end-0 z-10 w-24 min-w-24 border-s border-border bg-card group-hover:bg-secondary px-3 py-2">
                           <RowActions id={item.id} />
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>

         {/* Mobile cards */}
         <ul className="grid gap-2 md:hidden">
            {data.map((item) => (
               <li
                  key={item.id}
                  className="flex items-start gap-3 rounded-lg border border-border bg-card p-3"
               >
                  <div className="min-w-0 flex-1">
                     <div className="flex items-start justify-between gap-2">
                        <span className="truncate text-sm font-semibold">
                           {item.title}
                        </span>
                        <span className="whitespace-nowrap text-2xs tabular-nums text-muted-foreground">
                           {brandsT('productsCount', {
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
