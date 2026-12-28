'use client'

import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import { Input } from '@/components/admin/ui/input'
import { StatusBadge } from '@/components/admin/ui/status-badge'
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
   type ProductSearchParams,
   type ProductSortKey,
   type SortDirection,
   buildProductSortHref,
} from '@/lib/admin/product-filters'
import { getPriceBreakdown } from '@/lib/price'
import { productPath } from '@/lib/product-url'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn, formatter } from '@/lib/utils'
import messages from '@/message/fa.json'
import {
   ArrowDownIcon,
   ArrowUpDownIcon,
   ArrowUpIcon,
   EllipsisVerticalIcon,
   ExternalLinkIcon,
   PackageOpenIcon,
   PencilIcon,
   PlusIcon,
   SearchXIcon,
   XIcon,
} from 'lucide-react'
import { createTranslator } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import * as React from 'react'

import { type BulkAction, BulkBar, useBulkSelection } from './bulk-bar'
import { LOW_STOCK_THRESHOLD } from './constants'
import { ProductDeleteAction } from './product-delete-action'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_PRODUCTS = 'adminProducts' as const
const BG_TONE_DANGER = 'bg-tone-danger' as const
const BG_TONE_WARNING = 'bg-tone-warning' as const
const BG_TONE_SUCCESS = 'bg-tone-success' as const
const RETURN_MATH_MAX_MATH_MIN__50 = 50
const PERCENT_SCALE = 100
const RETURN_MATH_MAX_MATH_MIN__8 = 8
const STOCK_OUT_BADGE = 'stockOutBadge' as const
const STOCK_COUNT_LABEL = 'stockCountLabel' as const
const SUCCESS = 'success' as const
const NEUTRAL = 'neutral' as const
const STATUS_ACTIVE = 'statusActive' as const
const STATUS_DRAFT = 'statusDraft' as const
const STATUS_ARCHIVED = 'statusArchived' as const
const STATUS_INACTIVE = 'statusInactive' as const
const PRODUCT_DRAFT = 'DRAFT' as const
const PRODUCT_ARCHIVED = 'ARCHIVED' as const
const ACTIVE_OUT_OF_STOCK = 'activeOutOfStock' as const
const EDIT_PRODUCT = 'editProduct' as const
const ACTIONS = 'actions' as const
const VIEW_ON_SITE = 'viewOnSite' as const
const PRODUCTS_EMPTY_TITLE = 'productsEmptyTitle' as const
const PRODUCTS_FRESH_TITLE = 'productsFreshTitle' as const
const PRODUCTS_EMPTY_DESCRIPTION = 'productsEmptyDescription' as const
const PRODUCTS_FRESH_DESCRIPTION = 'productsFreshDescription' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const PRODUCTS_EMPTY_CLEAR = 'productsEmptyClear' as const
const PRODUCTS_FRESH_CTA = 'productsFreshCta' as const
const NONE = 'none' as const
const SORT_ASCENDING = 'asc' as const
const SORT_DESCENDING = 'desc' as const
const SELECT_ALL = 'selectAll' as const
const COL_PRODUCT = 'colProduct' as const
const COL_PRICE = 'colPrice' as const
const COL_CATEGORY = 'colCategory' as const
const COL_STOCK = 'colStock' as const
const COL_SALES = 'colSales' as const
const COL_STATUS = 'colStatus' as const
const COL_ACTIONS = 'colActions' as const
const SELECT_ROW = 'selectRow' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_products_components_table' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface ProductColumn {
   id: string
   title: string
   /** Raw integers, needed for the live breakdown rendered in the row. */
   priceValue: number
   discountValue: number
   category: string
   brand: string
   sales: number
   stock: number
   status: string
   isAvailable: boolean
   image: string | null
}

const productsT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_PRODUCTS,
})

interface ProductsTableProps {
   data: ProductColumn[]
   /**
    * Distinguishes «store has no products yet» from «filters matched nothing»
    * so the empty state can offer the right recovery.
    */
   hasActiveFilters?: boolean
   /** Marks the table as refreshing while a filter round-trips. */
   loading?: boolean
   /**
    * The sort the *page* actually applied, read from the URL by the server.
    * Passed in rather than derived here so the arrow can never claim a column
    * the database did not sort by.
    */
   sort?: { key: ProductSortKey; dir: SortDirection } | null
   /** Every filter, so a sort click keeps them. */
   params?: Record<string, string | undefined>
   /**
    * Runs a bulk action against the selected ids. Optional: the table is also
    * rendered in tests and in read-only previews where there is nothing to POST
    * to, and a selection bar with dead buttons is worse than no bar.
    */
   onBulkAction?: (ids: string[], action: BulkAction) => Promise<void>
   /** انباردار: inline stock editing via the inventory endpoint. */
   canEditStock?: boolean
}

/** The 56px thumb, 48px of image plus the hairline. */
function Thumb({ item }: Readonly<{ item: ProductColumn }>) {
   return (
      <span className="bg-secondary grid size-12 shrink-0 place-items-center overflow-hidden rounded-sm border border-border">
         {item.image ? (
            <Image
               src={item.image}
               alt={item.title}
               width={48}
               height={48}
               className="size-12 object-cover"
            />
         ) : (
            <PackageOpenIcon
               className="text-muted-foreground size-5"
               aria-hidden="true"
            />
         )}
      </span>
   )
}

/**
 * Stock as a number plus a 4px bar. Three steps, three colours, so the bar is
 * readable without a legend; the number stays for the exact value and is what
 * a screen reader gets.
 */
function stockTone(stock: number): string {
   if (stock === 0) return BG_TONE_DANGER
   if (stock <= LOW_STOCK_THRESHOLD) return BG_TONE_WARNING
   return BG_TONE_SUCCESS
}

/**
 * Width of the stock bar, as a percentage of a 50-unit shelf.
 *
 * The bar is measured against 50 because a warehouse and a single pair should
 * not look equally full; it floors at 8% so «one left» is still a visible dot,
 * and caps at 100% so nothing overflows the track. Stock 0 never reaches here
 * — it renders the red «ناموجود» badge instead.
 */
function stockWidth(stock: number): string {
   const formatMathMaxMathMinStockRETURNMATHMAXMATHMIN501Line177 = () => {
      const formatted =
         `${Math.max(Math.min(stock / RETURN_MATH_MAX_MATH_MIN__50, 1) * PERCENT_SCALE, RETURN_MATH_MAX_MATH_MIN__8)}%` as const
      return formatted
   }
   return formatMathMaxMathMinStockRETURNMATHMAXMATHMIN501Line177()
}

function StockCell({
   stock,
   productId,
   canEdit = false,
}: Readonly<{ stock: number; productId?: string; canEdit?: boolean }>) {
   const [value, setValue] = React.useState(String(stock))
   const [saving, setSaving] = React.useState(false)
   if (canEdit && productId) {
      const commit = async () => {
         const next = Number(value.replaceAll(/\D/g, ''))
         if (!Number.isFinite(next) || next === stock) {
            setValue(String(stock))
            return
         }
         setSaving(true)
         try {
            const response = await fetch(
               `/api/admin/products/${encodeURIComponent(productId)}/stock`,
               {
                  method: 'PATCH',
                  headers: { 'content-type': 'application/json' },
                  body: JSON.stringify({ stock: next }),
               }
            )
            if (!response.ok) setValue(String(stock))
         } catch {
            setValue(String(stock))
         } finally {
            setSaving(false)
         }
      }
      return (
         <Input
            aria-label={productsT(STOCK_COUNT_LABEL, { count: stock })}
            inputMode="numeric"
            dir="ltr"
            disabled={saving}
            value={value}
            onChange={(event) => {
               setValue(event.target.value)
            }}
            onBlur={() => {
               void commit()
            }}
            onKeyDown={(event) => {
               if (event.key === 'Enter') event.currentTarget.blur()
            }}
            className="h-9 w-20 rounded-md bg-muted/60 px-2 text-center text-xs font-medium tabular-nums outline-none focus:bg-muted"
         />
      )
   }
   const tone = stockTone(stock)

   if (stock === 0) {
      return <Badge tone="danger">{productsT(STOCK_OUT_BADGE)}</Badge>
   }

   return (
      <div className="flex min-w-16 flex-col gap-1">
         <span className="text-xs font-medium whitespace-nowrap tabular-nums">
            {productsT(STOCK_COUNT_LABEL, {
               count: formatter.number(stock),
            })}
         </span>
         <span
            aria-hidden
            className="bg-secondary h-1 w-full overflow-hidden rounded-full"
         >
            <span
               className={cn(
                  'block h-full w-(--stock-width) rounded-full',
                  tone
               )}
               style={
                  { '--stock-width': stockWidth(stock) } as React.CSSProperties
               }
            />
         </span>
      </div>
   )
}

/**
 * Availability and stock used to be two columns that could disagree: an
 * "available" product with zero stock, with nothing on the row saying so.
 * Availability is now a state chip and stock is a number; when they disagree
 * the row says so in words.
 */
function AvailabilityCell({
   value,
   status,
   stock,
}: Readonly<{ value: boolean; status: string; stock: number }>) {
   const outOfStock = stock === 0
   /* Lifecycle first: a draft that happens to be available is still a draft,
      and a published-but-unavailable product is inactive, not a draft. */
   let label = productsT(STATUS_INACTIVE)
   if (status === PRODUCT_DRAFT) label = productsT(STATUS_DRAFT)
   else if (status === PRODUCT_ARCHIVED) label = productsT(STATUS_ARCHIVED)
   else if (value) label = productsT(STATUS_ACTIVE)
   const live = status !== PRODUCT_DRAFT && status !== PRODUCT_ARCHIVED && value

   return (
      <div className="flex flex-col gap-1">
         <StatusBadge status={live ? SUCCESS : NEUTRAL}>{label}</StatusBadge>
         {live && outOfStock ? (
            <span className="text-tone-danger-text text-xs">
               {productsT(ACTIVE_OUT_OF_STOCK)}
            </span>
         ) : null}
      </div>
   )
}

function PriceCell({ item }: Readonly<{ item: ProductColumn }>) {
   const breakdown = getPriceBreakdown(item.priceValue, item.discountValue)

   return (
      <div className="flex flex-col gap-0.5">
         {/* The bold line is what the customer pays; the struck-through one is
            the list price it was cut from. This used to print `priceValue` above
            `breakdown.price` — the same number twice, since `breakdown.price` is
            the undiscounted price — while `finalPrice` appeared nowhere, so the
            only place a discounted product showed its real price was the wizard
            preview. `formatter.format` already appends «تومان»; adding the unit
            again printed «… تومان تومان». */}
         {/* `whitespace-nowrap` on both lines. The formatter appends «تومان», and
            at the table's column width that wrapped «۱٬۸۰۰٬۰۰۰» and «تومان»
            onto two lines — 48px of text in a 65px row — which pushed the struck
            price into the row below and read as overlapping numbers. */}
         <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
            {formatter.format(breakdown.finalPrice)}
         </span>
         {breakdown.discount > 0 ? (
            <span className="text-muted-foreground text-xs whitespace-nowrap tabular-nums line-through">
               {formatter.format(breakdown.price)}
            </span>
         ) : null}
      </div>
   )
}

/**
 * The row's actions.
 *
 * The menu is a `Popover` on purpose: it used to be an `absolute` div inside the
 * table's `overflow-x-auto` wrapper, which clipped it — the wrapper scrolls
 * horizontally, so it is also a clipping context, and the pinned action column
 * meant the menu was cut off exactly where you needed it. A popover renders in a
 * portal, so no ancestor can clip it and no ancestor picks up its scroll.
 *
 * "View on site" stays a link in the row (it is the common case) and is *not*
 * repeated inside the menu; duplication made a two-item menu look like three
 * actions. "Duplicate" and "Archive" are gone: the first pointed at
 * `/admin/products/new?from=…`, which the new-product page never read, so it
 * opened a blank form; the second was a greyed-out `<span>` with no handler.
 * A dead control is worse than a missing one — it looks like a bug in the app
 * rather than a feature that was never finished.
 */
/**
 * The row's actions.
 *
 * The menu is a `DropdownMenu`, not an `absolute` div inside the table: the
 * table's `overflow-x-auto` wrapper is a clipping context, so the menu was cut
 * off exactly where it was needed, and the pinned action column made that worse.
 * A Radix menu renders in a portal, so nothing clips it, and it comes with the
 * keyboard behaviour (arrow keys, Escape, focus return) that `role="menu"` on a
 * div promised but never implemented.
 *
 * "View on site" lives only in the menu. It used to be an icon on the row *and*
 * a menu item, so the same destination appeared twice and a two-action row
 * looked like three. "Duplicate" and "Archive" are gone: the first pointed at
 * `/admin/products/new?from=…`, which the new-product page never read, and the
 * second was muted text with no handler.
 */
function RowActions({ id, title }: Readonly<{ id: string; title: string }>) {
   const formatAdminProductsLine306 = () => {
      const formatted = `/admin/products/${id}` as const
      return formatted
   }
   const formatAdminProductsLine322 = () => {
      const formatted = `/admin/products/${id}` as const
      return formatted
   }
   return (
      <div className="flex shrink-0 items-center justify-end gap-1">
         <Button
            asChild
            variant="ghost"
            size="icon-sm"
            aria-label={productsT(EDIT_PRODUCT)}
         >
            <Link href={formatAdminProductsLine306()}>
               <PencilIcon className="size-4" aria-hidden />
            </Link>
         </Button>
         <DropdownMenu>
            <DropdownMenuTrigger asChild>
               <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={productsT(ACTIONS)}
               >
                  <EllipsisVerticalIcon className="size-4" aria-hidden />
               </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
               <DropdownMenuItem asChild>
                  <Link href={formatAdminProductsLine322()}>
                     <PencilIcon className="size-3.5" aria-hidden />
                     {productsT(EDIT_PRODUCT)}
                  </Link>
               </DropdownMenuItem>
               <DropdownMenuItem asChild>
                  <Link
                     href={productPath(id, title)}
                     target="_blank"
                     rel="noreferrer"
                  >
                     <ExternalLinkIcon className="size-3.5" aria-hidden />
                     {productsT(VIEW_ON_SITE)}
                  </Link>
               </DropdownMenuItem>
            </DropdownMenuContent>
         </DropdownMenu>
         <ProductDeleteAction id={id} />
      </div>
   )
}

function AdminTableEmptyState({
   hasActiveFilters,
}: Readonly<{ hasActiveFilters: boolean }>) {
   return (
      <AdminEmptyState
         icon={hasActiveFilters ? SearchXIcon : PackageOpenIcon}
         title={
            hasActiveFilters
               ? productsT(PRODUCTS_EMPTY_TITLE)
               : productsT(PRODUCTS_FRESH_TITLE)
         }
         description={
            hasActiveFilters
               ? productsT(PRODUCTS_EMPTY_DESCRIPTION)
               : productsT(PRODUCTS_FRESH_DESCRIPTION)
         }
         variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
         action={
            hasActiveFilters ? (
               <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/products">
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {productsT(PRODUCTS_EMPTY_CLEAR)}
                  </Link>
               </Button>
            ) : (
               <Button size="sm" asChild>
                  <Link href="/admin/products/new">
                     <PlusIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {productsT(PRODUCTS_FRESH_CTA)}
                  </Link>
               </Button>
            )
         }
      />
   )
}

interface SortHeaderProps {
   columnKey: ProductSortKey
   label: string
   className?: string
   sort: { key: ProductSortKey; dir: SortDirection } | null
   params: ProductSearchParams
}

function SortHeader({
   columnKey,
   label,
   className,
   sort,
   params,
}: Readonly<SortHeaderProps>) {
   const activeDirection = sort?.key === columnKey ? sort.dir : null
   const ariaSortByDirection = {
      asc: 'ascending',
      desc: 'descending',
   } as const
   const ariaSort = activeDirection
      ? ariaSortByDirection[activeDirection]
      : NONE
   let Icon = ArrowUpDownIcon
   if (activeDirection === SORT_ASCENDING) Icon = ArrowUpIcon
   else if (activeDirection === SORT_DESCENDING) Icon = ArrowDownIcon

   return (
      <th
         scope="col"
         aria-sort={ariaSort}
         className={cn(
            'text-muted-foreground px-3 py-2.5 text-start text-xs font-medium whitespace-nowrap',
            className
         )}
      >
         <Link
            href={buildProductSortHref(params, columnKey)}
            className="inline-flex items-center gap-1.5 hover:text-foreground"
         >
            {label}
            <Icon className="size-3.5" aria-hidden="true" />
         </Link>
      </th>
   )
}

export function ProductsTable({
   data,
   hasActiveFilters = false,
   loading = false,
   sort = null,
   params = {},
   onBulkAction,
   canEditStock = false,
}: Readonly<ProductsTableProps>) {
   const bulk = useBulkSelection()
   const selectable = Boolean(onBulkAction)
   const pageIds = React.useMemo(() => data.map((item) => item.id), [data])
   const allSelected =
      pageIds.length > 0 && bulk.selected.size === pageIds.length

   /* A selection that outlives its rows is a ghost action: after a filter
      change or a page turn, «۳ انتخاب شد» can refer to products no longer on
      screen, and the POST would still run on them. The selection is cleared
      whenever the visible page changes. */
   const firstId = pageIds[0]
   React.useEffect(() => {
      bulk.clear()
      // eslint-disable-next-line react-hooks/exhaustive-deps -- clear() is stable; the ids are the trigger
   }, [firstId, pageIds.length])

   if (data.length === 0) {
      return <AdminTableEmptyState hasActiveFilters={hasActiveFilters} />
   }

   /* The handler arrives as an argument rather than being read from the prop,
      so the `!onBulkAction` narrowing happens at the render site — a branch
      that is actually reachable and tested («bulk action without a handler»).
      Guarding inside this function instead would be a branch nothing can
      reach, and the coverage floor here is 100% for exactly that reason: an
      unreachable guard reads like a safety net while covering nothing. */
   async function runBulk(
      handler: NonNullable<typeof onBulkAction>,
      action: BulkAction
   ) {
      bulk.setBusy(true)
      try {
         await handler([...bulk.selected], action)
         bulk.clear()
      } finally {
         bulk.setBusy(false)
      }
   }

   return (
      <>
         {/* `hidden md:block`: below `md` the cards are the only view. Without
             it both rendered, the same products appeared twice in the
             accessibility tree, and the 640px-wide table forced a horizontal
             scroll on a 375px screen that led nowhere. */}
         {selectable && onBulkAction && (
            <BulkBar
               count={bulk.selected.size}
               onClear={bulk.clear}
               onAction={(action) => runBulk(onBulkAction, action)}
               busy={bulk.busy}
            />
         )}
         <div
            className={cn(
               'bg-card hidden w-full max-w-full min-w-0 overflow-x-auto rounded-lg border border-border md:block',
               loading && 'opacity-60 transition-opacity'
            )}
            aria-busy={loading || undefined}
         >
            <table className="w-full min-w-160 text-sm">
               <thead className="bg-card sticky top-0 z-10">
                  <tr className="border-b border-border">
                     {selectable && (
                        /* The header checkbox reflects the *page*, which is what
                           it selects. `aria-label` names that scope, because
                           «انتخاب همه» on a paged table is a promise it cannot
                           keep. */
                        <th scope="col" className="w-10 px-3 py-2.5">
                           <Checkbox
                              checked={allSelected}
                              aria-label={productsT(SELECT_ALL)}
                              onCheckedChange={() => {
                                 bulk.setAll(pageIds)
                              }}
                           />
                        </th>
                     )}
                     {/* Sortable: product, price, stock, sales. Category and
                         status are not — «دسته‌بندی» is a two-line cell of two
                         unrelated strings, and sorting a yes/no column gives
                         you two arbitrary-looking groups. Actions is not a
                         column of data at all. */}
                     <SortHeader
                        columnKey="title"
                        label={productsT(COL_PRODUCT)}
                        /* No floor on the title cell. `min-w-56` (224px) let
                           it grow to 263px, which pushed the table to 794px
                           inside a 718px viewport at 768px: «دسته‌بندی» collapsed
                           to zero width and the pinned action column was
                           clipped. The cell's own content truncates instead. */
                        className="max-w-64"
                        sort={sort}
                        params={params}
                     />
                     <SortHeader
                        columnKey="priceValue"
                        label={productsT(COL_PRICE)}
                        className="w-32"
                        sort={sort}
                        params={params}
                     />
                     <th
                        scope="col"
                        className="text-muted-foreground hidden w-36 px-3 py-2.5 text-start text-xs font-medium whitespace-nowrap min-[900px]:table-cell"
                     >
                        {productsT(COL_CATEGORY)}
                     </th>
                     <SortHeader
                        columnKey="stock"
                        label={productsT(COL_STOCK)}
                        className="w-24"
                        sort={sort}
                        params={params}
                     />
                     <SortHeader
                        columnKey="sales"
                        label={productsT(COL_SALES)}
                        className="hidden w-20 sm:table-cell"
                        sort={sort}
                        params={params}
                     />
                     <th
                        scope="col"
                        className="text-muted-foreground w-32 px-3 py-2.5 text-start text-xs font-medium whitespace-nowrap"
                     >
                        {productsT(COL_STATUS)}
                     </th>
                     <th
                        scope="col"
                        className="bg-card sticky end-0 w-22 min-w-22 border-s border-border px-3 py-2.5 text-start text-xs font-medium whitespace-nowrap"
                     >
                        <span className="text-muted-foreground">
                           {productsT(COL_ACTIONS)}
                        </span>
                     </th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {data.map((item) => {
                     const formatProductsTSELECTROWItemTitleLine588 = () => {
                        const formatted =
                           `${productsT(SELECT_ROW)}: ${item.title}` as const
                        return formatted
                     }
                     return (
                        <tr
                           key={item.id}
                           className={cn(
                              'group hover:bg-secondary/60 h-16 transition-colors',
                              bulk.selected.has(item.id) && 'bg-secondary/40'
                           )}
                        >
                           {selectable && (
                              <td className="px-3 py-2">
                                 <Checkbox
                                    checked={bulk.selected.has(item.id)}
                                    aria-label={formatProductsTSELECTROWItemTitleLine588()}
                                    onCheckedChange={() => {
                                       bulk.toggle(item.id)
                                    }}
                                 />
                              </td>
                           )}
                           {/* Every string in this cell has to be able to shrink,
                            or the column's min-content is a 26-character cuid and
                            the whole table overflows. `truncate` sets
                            `white-space: nowrap`, which makes min-content equal
                            to the full string — so the id gets `block` + the
                            container a `w-0` grown by `flex-1`, letting it
                            truncate against a width it does not define. */}
                           <td className="px-3 py-2">
                              <div className="flex min-w-0 items-center gap-2.5">
                                 <Thumb item={item} />
                                 <div className="flex w-0 min-w-0 flex-1 flex-col gap-0.5">
                                    <span
                                       className="line-clamp-2 text-xs font-medium leading-snug wrap-anywhere"
                                       title={item.title}
                                    >
                                       {item.title.trim() ||
                                          runtimeT('messageLine565')}
                                    </span>
                                    <span className="text-muted-foreground block truncate font-mono text-xs">
                                       {item.id}
                                    </span>
                                 </div>
                              </div>
                           </td>
                           <td className="w-32 px-3 py-2">
                              <PriceCell item={item} />
                           </td>
                           <td className="hidden px-3 py-2 min-[900px]:table-cell">
                              <span className="block truncate text-xs font-medium">
                                 {item.category}
                              </span>
                              <span className="text-muted-foreground block truncate text-xs">
                                 {item.brand}
                              </span>
                           </td>
                           <td className="px-3 py-2">
                              <StockCell
                                 stock={item.stock}
                                 productId={item.id}
                                 canEdit={canEditStock}
                              />
                           </td>
                           <td className="text-muted-foreground hidden px-3 py-2 text-xs tabular-nums sm:table-cell">
                              {formatter.number(item.sales)}
                           </td>
                           <td className="px-3 py-2">
                              <AvailabilityCell
                                 value={item.isAvailable}
                                 status={item.status}
                                 stock={item.stock}
                              />
                           </td>
                           {/* Pinned so a row is always actionable, however far the
                            table is scrolled sideways. */}
                           <td className="bg-card group-hover:bg-secondary/60 sticky end-0 w-22 min-w-22 border-s border-border px-2 py-2 transition-colors">
                              <RowActions id={item.id} title={item.title} />
                           </td>
                        </tr>
                     )
                  })}
               </tbody>
            </table>
         </div>

         {/* Below md the same data as cards: a horizontally scrolling table on a
             375px screen is a dead end, not a compromise. */}
         <ul className="grid grid-cols-1 gap-2 md:hidden">
            {data.map((item) => {
               const formatProductsTSELECTROWItemTitleLine667 =
                  `${productsT(SELECT_ROW)}: ${item.title}` as const
               return (
                  <li
                     key={item.id}
                     className={cn(
                        'bg-card flex min-w-0 items-start gap-3 rounded-lg border border-border p-3',
                        bulk.selected.has(item.id) && 'bg-secondary/40'
                     )}
                  >
                     {selectable && (
                        <Checkbox
                           checked={bulk.selected.has(item.id)}
                           className="mt-1.5"
                           aria-label={formatProductsTSELECTROWItemTitleLine667}
                           onCheckedChange={() => {
                              bulk.toggle(item.id)
                           }}
                        />
                     )}
                     <Thumb item={item} />
                     <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <span className="line-clamp-2 text-xs font-medium wrap-anywhere">
                           {item.title.trim() || runtimeT('messageLine565')}
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                           <AvailabilityCell
                              value={item.isAvailable}
                              status={item.status}
                              stock={item.stock}
                           />
                           {/* Labeled, not a bare number: on the card there
                            is no column header to say what it counts. */}
                           <span className="text-muted-foreground text-xs tabular-nums">
                              {productsT(STOCK_COUNT_LABEL, {
                                 count: formatter.number(item.stock),
                              })}
                           </span>
                        </div>
                        <PriceCell item={item} />
                     </div>
                     <RowActions id={item.id} title={item.title} />
                  </li>
               )
            })}
         </ul>
      </>
   )
}
