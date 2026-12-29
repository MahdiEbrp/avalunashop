'use client'

import { AlertModal } from '@/components/admin/modals/alert-modal'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Button } from '@/components/admin/ui/button'
import { formatJalaliDate } from '@/lib/attribute-inputs'
import { bannerScheduleState, isBannerPlacement } from '@/lib/banners'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import type { BannerWithIncludes } from '@/types/prisma'
import { format } from 'date-fns-jalali'
import {
   CheckIcon,
   ChevronDownIcon,
   ChevronUpIcon,
   EditIcon,
   GripVerticalIcon,
   ImageIcon,
   SearchXIcon,
   TrashIcon,
   XIcon,
} from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const HTTP_INTERNAL_ERROR_STATUS = 500
const API_ADMIN_BANNERS_REORDER = '/api/admin/banners/reorder' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const REORDER_FAILED = 'reorder failed' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const DELETE_FAILED = 'delete failed' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const STRING_FORMAT_BANNER_CREATED_AT = 'P' as const
const EDIT = 'edit' as const
const DELETE_2 = 'delete' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_banners_components_table' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface OrderEntry {
   id: string
   sortOrder: number
}

function StatusCell({ banner }: Readonly<{ banner: BannerWithIncludes }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBanners)
   /* Switched on is not the same as showing: a scheduled or ended banner is
      `isActive` yet invisible on the storefront, and labelling it «فعال»
      sent operators hunting for a banner no customer could see. */
   const state = bannerScheduleState(banner)
   const live = state === 'live'
   const label = {
      live: t('statusActive'),
      scheduled: t('scheduleScheduled'),
      ended: t('scheduleEnded'),
      inactive: t('statusInactive'),
   }[state]
   return (
      <span
         className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-semibold whitespace-nowrap',
            live
               ? 'bg-success/10 text-success'
               : 'bg-muted text-muted-foreground'
         )}
      >
         {live ? (
            <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
         ) : (
            <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
         )}
         <span>{label}</span>
      </span>
   )
}

function ScheduleCell({ banner }: Readonly<{ banner: BannerWithIncludes }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBanners)
   const state = bannerScheduleState(banner)
   const label = {
      live: t('scheduleLive'),
      scheduled: t('scheduleScheduled'),
      ended: t('scheduleEnded'),
      inactive: t('statusInactive'),
   }[state]
   const range = [
      banner.startsAt
         ? formatJalaliDate(
              new Date(banner.startsAt).toISOString().slice(0, 10)
           )
         : null,
      banner.endsAt
         ? formatJalaliDate(new Date(banner.endsAt).toISOString().slice(0, 10))
         : null,
   ].filter((date): date is string => date !== null)
   return (
      <span className="flex flex-col gap-0.5">
         <span
            className={cn(
               'text-2xs font-semibold',
               state === 'live' ? 'text-success' : 'text-muted-foreground'
            )}
         >
            {label}
         </span>
         {range.map((date) => (
            <span
               key={date}
               className="text-2xs whitespace-nowrap text-muted-foreground tabular-nums"
            >
               {date}
            </span>
         ))}
      </span>
   )
}

function PlacementCell({ banner }: Readonly<{ banner: BannerWithIncludes }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBanners)
   const placement = isBannerPlacement(banner.placement)
      ? banner.placement
      : 'HERO'
   const label = {
      HERO: t('placementHero'),
      PROMO: t('placementPromo'),
      CATEGORY: t('placementCategory'),
   }[placement]
   return (
      <span className="whitespace-nowrap text-muted-foreground">{label}</span>
   )
}

export function BannersTable({
   banners,
   order,
   hasActiveFilters,
}: Readonly<{
   banners: BannerWithIncludes[]
   order: OrderEntry[]
   hasActiveFilters: boolean
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBanners)
   const router = useRouter()
   const [busy, setBusy] = useState(false)
   const [target, setTarget] = useState<string | null>(null)
   const [dragId, setDragId] = useState<string | null>(null)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

   async function move(index: number, offset: number) {
      const items = [...order]
      const other = index + offset
      const current = items[index]
      const next = items[other]
      let payload: OrderEntry[] = [
         { id: current.id, sortOrder: next.sortOrder },
         { id: next.id, sortOrder: current.sortOrder },
      ]
      if (current.sortOrder === next.sortOrder) {
         if (items.length > HTTP_INTERNAL_ERROR_STATUS) {
            toast.error(t('reorderFailedToast'))
            return
         }
         items[index] = next
         items[other] = current
         payload = items.map((item, position) => ({
            id: item.id,
            sortOrder: position,
         }))
      }
      setBusy(true)
      try {
         const response = await fetch(API_ADMIN_BANNERS_REORDER, {
            method: HTTP_PATCH_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ items: payload }),
         })
         if (!response.ok) throw new Error(REORDER_FAILED)
         router.refresh()
      } catch {
         toast.error(t('reorderFailedToast'))
      } finally {
         setBusy(false)
      }
   }
   /* Drag-to-reorder: the visible rows move within the global order, then
      every position is renumbered so sortOrder stays a dense sequence.
      Up/down buttons remain as the keyboard/touch fallback. */
   async function dropOn(targetId: string) {
      if (!dragId || dragId === targetId || busy) return
      const items = [...order]
      const from = items.findIndex((item) => item.id === dragId)
      const to = items.findIndex((item) => item.id === targetId)
      if (from === -1 || to === -1) return
      const [moved] = items.splice(from, 1)
      items.splice(to, 0, moved)
      setDragId(null)
      setBusy(true)
      try {
         const response = await fetch(API_ADMIN_BANNERS_REORDER, {
            method: HTTP_PATCH_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               items: items.map((item, position) => ({
                  id: item.id,
                  sortOrder: position,
               })),
            }),
         })
         if (!response.ok) throw new Error(REORDER_FAILED)
         toast.success(t('reorderSavedToast'))
         router.refresh()
      } catch {
         toast.error(t('reorderFailedToast'))
      } finally {
         setBusy(false)
      }
   }
   async function remove(id: string) {
      setBusy(true)
      try {
         const formatApiAdminBannersLine127 = () => {
            const formatted = `/api/admin/banners/${id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminBannersLine127(), {
            method: HTTP_DELETE_METHOD,
         })
         if (!response.ok) throw new Error(DELETE_FAILED)
         toast.success(t('deletedToast'))
         router.refresh()
      } catch {
         toast.error(t('deleteFailedToast'))
      } finally {
         setBusy(false)
         setTarget(null)
      }
   }
   if (banners.length === 0)
      return (
         <AdminEmptyState
            icon={hasActiveFilters ? SearchXIcon : ImageIcon}
            title={hasActiveFilters ? t('noMatches') : t('emptyState')}
            variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
            action={
               hasActiveFilters ? (
                  <Button asChild size="sm" variant="outline">
                     <Link href="/admin/banners">
                        <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                        {t('filterClear')}
                     </Link>
                  </Button>
               ) : (
                  <Button asChild size="sm">
                     <Link href="/admin/banners/new">{t('addNew')}</Link>
                  </Button>
               )
            }
         />
      )
   return (
      <>
         {/* Cards below `lg`, not `md`: eight columns — thumbnail, schedule
            and four row actions — have a min-content width near 800px, so at
            tablet widths the table spilled past the page («از صفحه می‌زنه
            بیرون») even though it declared `min-w-160`. The actions cell is
            now honestly `w-40` for four `icon-sm` buttons (it was `w-24`
            around 172px of 40px buttons), the label and category cells
            truncate against a max width, the schedule dates stack instead
            of forming one wide range, and «تاریخ ثبت» waits for `xl`. */}
         <div className="hidden max-w-full min-w-0 overflow-x-auto rounded-xl border border-border bg-card lg:block">
            <table className="w-full min-w-160 text-sm">
               <thead className="bg-secondary/50 text-start text-2xs font-semibold text-muted-foreground">
                  <tr>
                     {[
                        t('colLabel'),
                        t('columnStatus'),
                        t('columnPlacement'),
                        t('columnSchedule'),
                        t('columnCategory'),
                        t('colCreatedAt'),
                        t('colSort'),
                        t('columnActions'),
                     ].map((heading) => {
                        let headingClass = 'px-3 py-2.5 text-start'
                        if (heading === t('columnActions')) {
                           headingClass =
                              'sticky end-0 z-10 w-40 min-w-40 border-s border-border bg-secondary px-2 py-2.5 text-start'
                        } else if (heading === t('colCreatedAt')) {
                           headingClass =
                              'hidden px-3 py-2.5 text-start xl:table-cell'
                        }
                        return (
                           <th
                              key={heading}
                              scope="col"
                              className={headingClass}
                           >
                              {heading}
                           </th>
                        )
                     })}
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {banners.map((banner) => {
                     const index = order.findIndex(
                        (item) => item.id === banner.id
                     )
                     return (
                        <tr
                           key={banner.id}
                           draggable={!busy}
                           onDragStart={() => {
                              setDragId(banner.id)
                           }}
                           onDragEnd={() => {
                              setDragId(null)
                           }}
                           onDragOver={(event) => {
                              event.preventDefault()
                           }}
                           onDrop={(event) => {
                              event.preventDefault()
                              void dropOn(banner.id)
                           }}
                           className={cn(
                              'group align-middle transition-colors hover:bg-muted/40',
                              dragId === banner.id && 'opacity-50'
                           )}
                        >
                           <td className="max-w-72 px-3 py-2">
                              <div className="flex min-w-0 items-center gap-3">
                                 <GripVerticalIcon
                                    className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground"
                                    aria-label={t('dragToReorder')}
                                 />
                                 <Image
                                    src={banner.image}
                                    alt={banner.altText || ''}
                                    width={80}
                                    height={48}
                                    className="h-10 w-16 shrink-0 rounded-md object-cover"
                                 />
                                 <span
                                    className="min-w-0 truncate font-semibold"
                                    title={banner.label}
                                 >
                                    {banner.label}
                                 </span>
                              </div>
                           </td>
                           <td className="px-3 py-2">
                              <StatusCell banner={banner} />
                           </td>
                           <td className="px-3 py-2">
                              <PlacementCell banner={banner} />
                           </td>
                           <td className="px-3 py-2">
                              <ScheduleCell banner={banner} />
                           </td>
                           <td className="max-w-40 px-3 py-2 text-muted-foreground">
                              <span
                                 className="block truncate"
                                 title={banner.categories
                                    .map((category) => category.title)
                                    .join(
                                       runtimeT(
                                          'categories_map_category_cateLine200'
                                       )
                                    )}
                              >
                                 {banner.categories
                                    .map((category) => category.title)
                                    .join(
                                       runtimeT(
                                          'categories_map_category_cateLine200'
                                       )
                                    ) || t('noCategory')}
                              </span>
                           </td>
                           <td className="hidden px-3 py-2 whitespace-nowrap tabular-nums xl:table-cell">
                              {format(
                                 banner.createdAt,
                                 STRING_FORMAT_BANNER_CREATED_AT
                              )}
                           </td>
                           <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                              {nf.format(banner.sortOrder)}
                           </td>
                           <td className="sticky end-0 z-10 w-40 min-w-40 border-s border-border bg-card group-hover:bg-secondary px-2 py-2">
                              <Actions
                                 id={banner.id}
                                 index={index}
                                 count={order.length}
                                 busy={busy}
                                 onMove={move}
                                 onDelete={setTarget}
                              />
                           </td>
                        </tr>
                     )
                  })}
               </tbody>
            </table>
         </div>
         <ul className="grid grid-cols-1 gap-2 lg:hidden">
            {banners.map((banner) => {
               const index = order.findIndex((item) => item.id === banner.id)
               return (
                  // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- drag is an enhancement; up/down buttons are the accessible reorder path
                  <li
                     key={banner.id}
                     draggable={!busy}
                     onDragStart={() => {
                        setDragId(banner.id)
                     }}
                     onDragEnd={() => {
                        setDragId(null)
                     }}
                     onDragOver={(event) => {
                        event.preventDefault()
                     }}
                     onDrop={(event) => {
                        event.preventDefault()
                        void dropOn(banner.id)
                     }}
                     className={cn(
                        'min-w-0 rounded-xl border border-border bg-card p-3',
                        dragId === banner.id && 'opacity-50'
                     )}
                  >
                     <div className="flex items-start gap-3">
                        <GripVerticalIcon
                           className="mt-1 h-4 w-4 shrink-0 cursor-grab text-muted-foreground"
                           aria-label={t('dragToReorder')}
                        />
                        <Image
                           src={banner.image}
                           alt={banner.altText || ''}
                           width={80}
                           height={48}
                           className="h-12 w-20 shrink-0 rounded-md object-cover"
                        />
                        <div className="min-w-0 flex-1">
                           <div className="flex items-start justify-between gap-2">
                              <span className="min-w-0 truncate text-sm font-semibold">
                                 {banner.label}
                              </span>
                              <span className="shrink-0 text-2xs whitespace-nowrap tabular-nums text-muted-foreground">
                                 {format(
                                    banner.createdAt,
                                    STRING_FORMAT_BANNER_CREATED_AT
                                 )}
                              </span>
                           </div>
                           <p className="mt-1 min-w-0 text-2xs text-muted-foreground">
                              <PlacementCell banner={banner} />
                              {' · '}
                              <ScheduleCell banner={banner} />
                           </p>
                           <p className="mt-1 truncate text-2xs text-muted-foreground">
                              {banner.categories
                                 .map((category) => category.title)
                                 .join(
                                    runtimeT(
                                       'categories_map_category_cateLine200'
                                    )
                                 ) || t('noCategory')}
                           </p>
                        </div>
                     </div>
                     <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
                        <div className="flex flex-wrap items-center gap-2">
                           <StatusCell banner={banner} />
                           <span className="text-2xs tabular-nums text-muted-foreground">
                              {t('colSort')}
                              {runtimeT('textLine260')}
                              {nf.format(banner.sortOrder)}
                           </span>
                        </div>
                        <Actions
                           id={banner.id}
                           index={index}
                           count={order.length}
                           busy={busy}
                           onMove={move}
                           onDelete={setTarget}
                        />
                     </div>
                  </li>
               )
            })}
         </ul>
         {target ? (
            <AlertModal
               isOpen
               onClose={() => {
                  setTarget(null)
               }}
               onConfirm={() => {
                  void remove(target)
               }}
               loading={busy}
            />
         ) : null}
      </>
   )
}

function Actions({
   id,
   index,
   count,
   busy,
   onMove,
   onDelete,
}: Readonly<{
   id: string
   index: number
   count: number
   busy: boolean
   onMove: (index: number, offset: number) => Promise<void>
   onDelete: (id: string) => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBanners)
   const common = useTranslations(MESSAGE_NAMESPACE.common)
   const formatAdminBannersLine359 = () => {
      const formatted = `/admin/banners/${id}` as const
      return formatted
   }
   return (
      <div className="flex flex-nowrap items-center gap-1">
         <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={busy || index <= 0}
            aria-label={t('moveUp')}
            title={t('moveUp')}
            onClick={() => {
               void onMove(index, -1)
            }}
         >
            <ChevronUpIcon className="h-4 w-4" />
         </Button>
         <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={busy || index < 0 || index >= count - 1}
            aria-label={t('moveDown')}
            title={t('moveDown')}
            onClick={() => {
               void onMove(index, 1)
            }}
         >
            <ChevronDownIcon className="h-4 w-4" />
         </Button>
         <Button asChild size="icon-sm" variant="ghost">
            <Link
               href={formatAdminBannersLine359()}
               aria-label={common(EDIT)}
               title={common(EDIT)}
            >
               <EditIcon className="h-4 w-4" />
            </Link>
         </Button>
         <Button
            type="button"
            size="icon-sm"
            variant="ghost"
            disabled={busy}
            aria-label={common(DELETE_2)}
            title={common(DELETE_2)}
            onClick={() => {
               onDelete(id)
            }}
         >
            <TrashIcon className="h-4 w-4 text-destructive" />
         </Button>
      </div>
   )
}
