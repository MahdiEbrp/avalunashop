'use client'

import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'
import * as React from 'react'

const PERSIAN_LOCALE = 'fa' as const
const COMMON = 'common' as const
const EXPORT_CONST_PAGE_SIZES_A_25 = 25
const EXPORT_CONST_PAGE_SIZES_A_50 = 50
const PERCENT_SCALE = 100
const SHOWING_RANGE = 'showingRange' as const
const ROWS_PER_PAGE = 'rowsPerPage' as const
const PAGINATION = 'pagination' as const
const PREVIOUS = 'previous' as const
const STRING_ENTRY_GAP = 'gap' as const
const NEXT = 'next' as const
const IF_TOTAL_PAGES_7 = 7

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_admin_shared_pagination_bar' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const commonT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/** Rows-per-page choices. 25 is the default because 12 cut most catalogues in
 *  half; 100 is the largest that still scans as a list rather than a dump. */
export const PAGE_SIZES = [
   EXPORT_CONST_PAGE_SIZES_A_25,
   EXPORT_CONST_PAGE_SIZES_A_50,
   PERCENT_SCALE,
] as const
export const DEFAULT_PAGE_SIZE = 25

export interface PaginationBarProps {
   /** 1-based. */
   page: number
   pageSize: number
   /** Rows after filters — the number the range sentence counts to. */
   total: number
   /**
    * A URL template holding `{page}`, e.g. `/admin/products?stock=low&page={page}`.
    *
    * This is a string, not a function, on purpose: every caller of this bar is
    * a Server Component, and React cannot serialise a function across the
    * server/client boundary — passing one threw «Functions cannot be passed
    * directly to Client Components» and took `/admin/products` down with a 500.
    * The template carries the same information (the current filters) in a
    * shape that survives the boundary.
    */
   hrefTemplate: string
   /**
    * A URL template holding `{size}`, e.g.
    * `/admin/products?stock=low&per={size}`. The picker goes to page 1, so the
    * template must not carry a `page` parameter.
    */
   sizeTemplate: string
   /** Rendered between the range sentence and the pager (the export action). */
   actions?: React.ReactNode
}

/**
 * Substitutes `{key}` placeholders; the values are always plain numbers.
 *
 * The encoded spelling is handled too: `URLSearchParams` percent-encodes the
 * braces, so a template built with it arrives holding `%7Bpage%7D` and a plain
 * `{page}` search would silently find nothing and leave a raw placeholder in
 * the href.
 */
export function fillTemplate(
   template: string,
   values: Record<string, number>
): string {
   let out = template
   for (const [key, value] of Object.entries(values)) {
      const formatLine87 = () => {
         const formatted = `{${key}}` as const
         return formatted
      }
      const formatLine88 = () => {
         const formatted = `{${key}}` as const
         return formatted
      }
      out = out
         .replaceAll(formatLine87(), String(value))
         .replaceAll(encodeURIComponent(formatLine88()), String(value))
   }
   return out
}

/**
 * The bar under a table: «نمایش ۱ تا ۲۵ از ۱۲۴», a page-size picker, and the
 * page numbers.
 *
 * It replaced a pair of «قبلی/بعدی» links and a «صفحه ۲ از ۱۱» caption. With
 * two-way paging only, reaching page 7 of a 300-product catalogue meant six
 * clicks; the window below always offers the first page, the last page, and
 * the two neighbours of where you are.
 */
export function PaginationBar({
   page: requestedPage,
   pageSize,
   total,
   hrefTemplate,
   sizeTemplate,
   actions,
}: Readonly<PaginationBarProps>) {
   const totalPages = totalPagesFor(total, pageSize)
   /* Defensive clamp: callers clamp before querying, but the caption must
      never read «نمایش ۹۹۹ تا …» even if one forgets. */
   const page = clampPage(requestedPage, total, pageSize)
   const from = total === 0 ? 0 : (page - 1) * pageSize + 1
   const to = Math.min(page * pageSize, total)
   const pageHref = (next: number) => fillTemplate(hrefTemplate, { page: next })
   const sizeHref = (size: number) => fillTemplate(sizeTemplate, { size })

   return (
      <div className="flex min-w-0 flex-col gap-3 text-xs sm:flex-row sm:items-center sm:justify-between">
         <div className="flex flex-wrap items-center gap-3">
            <p className="text-muted-foreground tabular-nums">
               {commonT(SHOWING_RANGE, {
                  from: nf.format(from),
                  to: nf.format(to),
                  total: nf.format(total),
               })}
            </p>
            <label className="text-muted-foreground flex items-center gap-1.5">
               <span className="sr-only">{commonT(ROWS_PER_PAGE)}</span>
               <Select
                  value={String(pageSize)}
                  onValueChange={(value) => {
                     globalThis.location.assign(sizeHref(Number(value)))
                  }}
               >
                  <SelectTrigger
                     aria-label={commonT(ROWS_PER_PAGE)}
                     className="w-auto min-h-10 border-transparent bg-muted/60 shadow-none focus:bg-muted focus:ring-0 focus:ring-offset-0 px-2.5 text-xs tabular-nums"
                  >
                     {/* A page size outside PAGE_SIZES (a hand-edited URL)
                         still shows itself instead of a blank trigger. */}
                     <SelectValue placeholder={nf.format(pageSize)} />
                  </SelectTrigger>
                  <SelectContent>
                     {PAGE_SIZES.map((size) => (
                        <SelectItem key={size} value={String(size)}>
                           {nf.format(size)}
                        </SelectItem>
                     ))}
                  </SelectContent>
               </Select>
            </label>
            {actions}
         </div>

         {/* One page (or none) needs no pager: «صفحه ۱ از ۱» with both arrows
            disabled is noise under every small list. The range sentence,
            size picker and export action above stay. */}
         {totalPages > 1 ? (
            <nav
               aria-label={commonT(PAGINATION)}
               className="flex max-w-full flex-wrap items-center gap-1"
            >
               {/* In RTL «قبلی» points right and «بعدی» points left, so each
                arrow is the mirrored one. */}
               <PageLink
                  href={pageHref(page - 1)}
                  disabled={page <= 1}
                  label={commonT(PREVIOUS)}
               >
                  <ChevronRightIcon className="size-4" aria-hidden />
               </PageLink>

               {pageWindow(page, totalPages).map((entry, index) => {
                  const formatGapLine168 = () => {
                     const formatted = `gap-${index}` as const
                     return formatted
                  }
                  return entry === STRING_ENTRY_GAP ? (
                     <span
                        key={formatGapLine168()}
                        aria-hidden
                        className="text-muted-foreground px-1"
                     >
                        {runtimeT('textLine151')}
                     </span>
                  ) : (
                     <PageLink
                        key={entry}
                        href={pageHref(entry)}
                        current={entry === page}
                        label={nf.format(entry)}
                     >
                        {nf.format(entry)}
                     </PageLink>
                  )
               })}

               <PageLink
                  href={pageHref(page + 1)}
                  disabled={page >= totalPages}
                  label={commonT(NEXT)}
               >
                  <ChevronLeftIcon className="size-4" aria-hidden />
               </PageLink>
            </nav>
         ) : null}
      </div>
   )
}

/**
 * First, last, current, and one neighbour each side — with `gap` where a jump
 * was elided. `totalPages <= 7` is shown in full because eliding two pages in
 * a seven-page list is more confusing than it saves.
 */
export function pageWindow(
   page: number,
   totalPages: number
): (number | 'gap')[] {
   if (totalPages <= IF_TOTAL_PAGES_7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1)
   }

   const pages = new Set<number>([1, totalPages, page, page - 1, page + 1])
   const sorted = [...pages]
      .filter((value) => value >= 1 && value <= totalPages)
      .toSorted((a, b) => a - b)

   const result: (number | 'gap')[] = []
   let previous = 0
   for (const value of sorted) {
      if (value - previous > 1) result.push(STRING_ENTRY_GAP)
      result.push(value)
      previous = value
   }
   return result
}

function PageLink({
   href,
   children,
   label,
   current = false,
   disabled = false,
}: Readonly<{
   href: string
   children: React.ReactNode
   label: string
   current?: boolean
   disabled?: boolean
}>) {
   const base =
      'inline-flex h-8 min-w-8 items-center justify-center rounded-sm px-2 text-xs tabular-nums transition-colors'

   if (disabled) {
      return (
         <span
            aria-disabled="true"
            aria-label={label}
            className={cn(base, 'text-muted-foreground/40')}
         >
            {children}
         </span>
      )
   }

   if (current) {
      return (
         <span
            aria-current="page"
            aria-label={label}
            className={cn(
               base,
               'bg-primary text-primary-foreground font-medium'
            )}
         >
            {children}
         </span>
      )
   }

   return (
      <Link
         href={href}
         aria-label={label}
         className={cn(
            base,
            'text-muted-foreground hover:bg-secondary hover:text-foreground'
         )}
      >
         {children}
      </Link>
   )
}
