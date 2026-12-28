'use client'

import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { Button } from '@/components/admin/ui/button'
import type { CategorySort } from '@/lib/admin/categories'
import type { CategoryNode } from '@/lib/category-tree'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import {
   CircleSlashIcon,
   FolderRootIcon,
   FolderTreeIcon,
   PackageIcon,
   PlusIcon,
} from 'lucide-react'
import { createTranslator } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useCallback, useState } from 'react'

import { AddCategoryDialog } from './add-category-dialog'
import { CategoryFilters } from './filters'
import { QuickEditDialog, type QuickEditTarget } from './quick-edit-dialog'
import { CategoryTable, type CategoryTreeItem } from './table'

const ROOT = 'root' as const

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_CATEGORIES = 'adminCategories' as const
const PAGE_TITLE = 'pageTitle' as const
const PAGE_DESCRIPTION = 'pageDescription' as const
const EXPORT_CSV_COUNT = 'exportCsvCount' as const
const XLSX = 'xlsx' as const
const CSV_SEMICOLON = 'csv-semicolon' as const
const CSV_FORMATS_XLSX_CSV_S = 'csv' as const
const ADD_NEW = 'addNew' as const
const TOTAL = 'total' as const
const STATS_TOTAL = 'statsTotal' as const
const ROOTS = 'roots' as const
const STATS_ROOTS = 'statsRoots' as const
const PRODUCTS = 'products' as const
const STATS_PRODUCTS = 'statsProducts' as const
const INACTIVE = 'inactive' as const
const STATS_INACTIVE = 'statsInactive' as const
const WARNING = 'warning' as const
const DEFAULT = 'default' as const
const CLOSED = 'closed' as const

const categoriesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CATEGORIES,
})
const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

interface CategoriesManagerProps {
   /** Page-sliced, already-pruned tree — what the user sees. */
   tree: CategoryNode[]
   /** Unfiltered flat list — the stats stay global on purpose. */
   flat: CategoryTreeItem[]
   /** Number of nodes still visible after filtering — the header count. */
   visibleCount: number
   /** Distinct products across all categories; summing per-category counts
       would double-count a product filed under several categories. */
   totalProducts?: number
   exportParams: Readonly<object>
   sort: CategorySort
   hasActiveFilters: boolean
}

export function CategoriesManager({
   tree,
   flat,
   visibleCount,
   totalProducts: distinctTotalProducts,
   exportParams,
   sort,
   hasActiveFilters,
}: Readonly<CategoriesManagerProps>) {
   const router = useRouter()
   const [quickEdit, setQuickEdit] = useState<QuickEditTarget | null>(null)
   const [addOpen, setAddOpen] = useState(false)
   const [addParentId, setAddParentId] = useState<string | null>(null)
   const [addParentTitle, setAddParentTitle] = useState<string | null>(null)

   const refresh = useCallback(() => {
      router.refresh()
   }, [router])

   const findTitle = useCallback(function findTitle(
      items: CategoryNode[],
      id: string
   ): string | null {
      for (const item of items) {
         if (item.id === id) return item.title
         const nested = findTitle(item.children, id)
         if (nested) return nested
      }
      return null
   }, [])

   const totalProducts =
      distinctTotalProducts ??
      flat.reduce((sum, item) => sum + item.productCount, 0)
   const inactive = flat.filter((item) => !item.isActive).length
   const rootCount = flat.filter((item) => item.parentId === null).length

   const formatAddOpenAddParentIdRoot = () => {
      const formatted = `${addOpen}-${addParentId ?? ROOT}` as const
      return formatted
   }
   return (
      <>
         <AdminPageHeader
            title={categoriesT(PAGE_TITLE, { count: nf.format(visibleCount) })}
            description={categoriesT(PAGE_DESCRIPTION)}
            actions={
               <>
                  <ExportMenu
                     count={visibleCount}
                     endpoint="/api/admin/categories/export"
                     filename="categories.csv"
                     label={categoriesT(EXPORT_CSV_COUNT, {
                        count: nf.format(visibleCount),
                     })}
                     formats={[XLSX, CSV_SEMICOLON, CSV_FORMATS_XLSX_CSV_S]}
                     params={exportParams}
                  />
                  <Button
                     type="button"
                     onClick={() => {
                        setAddParentId(null)
                        setAddParentTitle(null)
                        setAddOpen(true)
                     }}
                  >
                     <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />
                     {categoriesT(ADD_NEW)}
                  </Button>
               </>
            }
         />

         <AdminStats
            items={[
               {
                  id: TOTAL,
                  label: categoriesT(STATS_TOTAL),
                  value: nf.format(flat.length),
                  icon: FolderTreeIcon,
               },
               {
                  id: ROOTS,
                  label: categoriesT(STATS_ROOTS),
                  value: nf.format(rootCount),
                  icon: FolderRootIcon,
               },
               {
                  id: PRODUCTS,
                  label: categoriesT(STATS_PRODUCTS),
                  value: nf.format(totalProducts),
                  icon: PackageIcon,
               },
               {
                  id: INACTIVE,
                  label: categoriesT(STATS_INACTIVE),
                  value: nf.format(inactive),
                  tone: inactive > 0 ? WARNING : DEFAULT,
                  icon: CircleSlashIcon,
               },
            ]}
         />

         <CategoryFilters />

         <CategoryTable
            tree={tree}
            sort={sort}
            hasActiveFilters={hasActiveFilters}
            onQuickEdit={(node) => {
               setQuickEdit({
                  id: node.id,
                  title: node.title,
                  description: node.description,
                  parentId: node.parentId,
               })
            }}
            onAddChild={(parentId) => {
               setAddParentId(parentId)
               setAddParentTitle(findTitle(tree, parentId))
               setAddOpen(true)
            }}
            onDeleted={refresh}
            onChanged={refresh}
         />

         <QuickEditDialog
            key={quickEdit?.id ?? CLOSED}
            categories={flat}
            target={quickEdit}
            onOpenChange={(open) => {
               /* v8 ignore next -- radix only emits close events for a controlled dialog */
               if (!open) setQuickEdit(null)
            }}
            onSaved={refresh}
         />
         <AddCategoryDialog
            key={formatAddOpenAddParentIdRoot()}
            categories={flat}
            isOpen={addOpen}
            parentId={addParentId}
            parentTitle={addParentTitle}
            onOpenChange={setAddOpen}
            onSaved={refresh}
         />
      </>
   )
}
