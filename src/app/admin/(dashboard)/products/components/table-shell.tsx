'use client'

import type { ProductSortKey, SortDirection } from '@/lib/admin/product-filters'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import toast from 'react-hot-toast'

import type { BulkAction } from './bulk-bar'
import { type ProductColumn, ProductsTable } from './table'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_PRODUCTS = 'adminProducts' as const
const API_ADMIN_PRODUCTS_BULK = '/api/admin/products/bulk' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const WARNING_SYMBOL = '⚠️' as const
const INFO_SYMBOL = 'ℹ️' as const

const t = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_PRODUCTS,
})

interface ProductsTableShellProps {
   data: ProductColumn[]
   hasActiveFilters: boolean
   sort: { key: ProductSortKey; dir: SortDirection } | null
   params: Record<string, string | undefined>
   canEditStock?: boolean
}

/**
 * The table plus its one network call.
 *
 * The table itself stays a pure component with no `fetch` in it; the wiring
 * lives here so the table can still be rendered in a test without a server, and
 * so there is exactly one place that knows the endpoint and what its response
 * means.
 *
 * The three-outcome toast is the point of this component. «قابل فروش شود» on
 * rows that were already available changes nothing, and a green «به‌روزرسانی
 * شد» would be a lie the admin would believe. The partial case is reported
 * separately too: ids can vanish between the click and the request (another
 * tab, a concurrent delete) and the other rows still change.
 */
/**
 * A neutral toast with an icon.
 *
 * `react-hot-toast` declares its default export as a call signature with an
 * `icon` option — it has `success` and `error` but no `warning` or `message`
 * method, so the icon carries that meaning. Wrapping the call keeps that fact
 * in one place instead of looking like a mistake at two call sites.
 */
function notify(message: string, icon: string) {
   toast(message, { icon })
}

async function postBulkAction(ids: string[], action: BulkAction) {
   try {
      const res = await fetch(API_ADMIN_PRODUCTS_BULK, {
         method: HTTP_POST_METHOD,
         headers: { 'Content-Type': JSON_CONTENT_TYPE },
         body: JSON.stringify({ ids, action }),
      })

      if (!res.ok) {
         const body = (await res.json().catch(() => null)) as {
            error?: string
         } | null
         toast.error(body?.error ?? t('bulkFailed'))
         return
      }

      const result = (await res.json()) as {
         updated: number
         unchanged: number
         skipped: number
      }
      const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

      if (result.skipped > 0) {
         /* A warning, not a success: part of what the admin selected was not
            there. `react-hot-toast` has `success` and `error` and nothing
            between, so the icon carries that meaning. */
         notify(
            t('bulkPartial', {
               updated: nf.format(result.updated),
               skipped: nf.format(result.skipped),
            }),
            WARNING_SYMBOL
         )
      } else if (result.updated === 0) {
         /* Neither success nor error: nothing was wrong and nothing changed.
            A neutral toast is the honest third answer. */
         notify(t('bulkNothingChanged'), INFO_SYMBOL)
      } else {
         toast.success(t('bulkSuccess', { count: nf.format(result.updated) }))
      }
   } catch {
      /* Network failure: the rows may or may not have changed. Saying
         «انجام نشد» is the safe claim — the next read of the list will show
         the truth either way, and the alternative is telling someone a bulk
         change worked when it did not. */
      toast.error(t('bulkFailed'))
   }
}

export function ProductsTableShell({
   data,
   hasActiveFilters,
   sort,
   params,
   canEditStock = false,
}: Readonly<ProductsTableShellProps>) {
   return (
      <ProductsTable
         data={data}
         hasActiveFilters={hasActiveFilters}
         sort={sort}
         params={params}
         onBulkAction={postBulkAction}
         canEditStock={canEditStock}
      />
   )
}
