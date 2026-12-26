'use client'

import { AlertModal } from '@/components/admin/modals/alert-modal'
import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { useSyncedState } from '@/hooks/use-synced-state'
import type { CodeStatus } from '@/lib/admin/codes'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import {
   CheckIcon,
   CircleSlashIcon,
   ClockIcon,
   SaveIcon,
   SearchXIcon,
   TagIcon,
   Trash2Icon,
   XIcon,
} from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_CODES = 'adminCodes' as const
const CODES_EMPTY_TITLE = 'codesEmptyTitle' as const
const CODES_FRESH_TITLE = 'codesFreshTitle' as const
const CODES_EMPTY_DESCRIPTION = 'codesEmptyDescription' as const
const CODES_FRESH_DESCRIPTION = 'codesFreshDescription' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const CODES_EMPTY_CLEAR = 'codesEmptyClear' as const
const MIN_ORDER_SHORT = 'minOrderShort' as const
const MAX_USES_SHORT = 'maxUsesShort' as const
const PERCENT_ARIA = 'percentAria' as const
const STOCK_ARIA = 'stockAria' as const
const SAVE = 'save' as const
const ERR_IN_USE = 'errInUse' as const
const DELETE_2 = 'delete' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const ERR_SAVE_FAILED = 'errSaveFailed' as const
const SAVED_SUCCESS = 'savedSuccess' as const
const ERR_SAVE_FALLBACK = 'errSaveFallback' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const DISCOUNT_CODE_IN_USE_2 = 'DISCOUNT_CODE_IN_USE' as const
const ERR_DELETE_FAILED = 'errDeleteFailed' as const
const DELETED_SUCCESS = 'deletedSuccess' as const
const ERR_DELETE_FALLBACK = 'errDeleteFallback' as const
const COL_CODE = 'colCode' as const
const COL_PERCENT = 'colPercent' as const
const COL_STOCK = 'colStock' as const
const COL_LIMITS = 'colLimits' as const
const COL_ORDERS = 'colOrders' as const
const COL_VALIDITY = 'colValidity' as const
const COL_STATUS = 'colStatus' as const
const COL_ACTIONS = 'colActions' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_codes_components_table' as const
const runtimeT = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export interface CodeColumn {
   id: string
   code: string
   description: string | null
   percent: number
   stock: number
   minOrderAmount: number
   maxUsesPerUser: number
   /** Preformatted Jalali «{start} تا {end}» — every viewer reads it alike. */
   validity: string
   orders: number
   status: CodeStatus
}

const codesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CODES,
})

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

interface CodesTableProps {
   data: CodeColumn[]
   /**
    * Distinguishes «store has no codes yet» from «filters matched nothing»
    * so the empty state can offer the right recovery.
    */
   hasActiveFilters?: boolean
}

const statusLabelKeys: Record<
   CodeStatus,
   'statusActive' | 'statusUpcoming' | 'statusExpired' | 'statusExhausted'
> = {
   active: 'statusActive',
   upcoming: 'statusUpcoming',
   expired: 'statusExpired',
   exhausted: 'statusExhausted',
}

const statusStyles: Record<
   CodeStatus,
   { className: string; Icon: typeof CheckIcon }
> = {
   active: { className: 'bg-success/10 text-success', Icon: CheckIcon },
   upcoming: {
      className: 'bg-warning-soft text-warning-foreground',
      Icon: ClockIcon,
   },
   expired: { className: 'bg-muted text-muted-foreground', Icon: XIcon },
   exhausted: {
      className: 'bg-destructive/10 text-destructive',
      Icon: CircleSlashIcon,
   },
}

function StatusPill({ status }: Readonly<{ status: CodeStatus }>) {
   const { className, Icon } = statusStyles[status]
   const label = codesT(statusLabelKeys[status])

   return (
      <span
         className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-2xs font-semibold',
            className
         )}
      >
         <Icon className="h-3.5 w-3.5" aria-hidden="true" />
         <span className="text-2xs">{label}</span>
      </span>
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
               ? codesT(CODES_EMPTY_TITLE)
               : codesT(CODES_FRESH_TITLE)
         }
         description={
            hasActiveFilters
               ? codesT(CODES_EMPTY_DESCRIPTION)
               : codesT(CODES_FRESH_DESCRIPTION)
         }
         variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
         action={
            hasActiveFilters ? (
               <Button size="sm" variant="outline" asChild>
                  <Link href="/admin/codes">
                     <XIcon className="me-1.5 h-4 w-4" aria-hidden="true" />
                     {codesT(CODES_EMPTY_CLEAR)}
                  </Link>
               </Button>
            ) : undefined
         }
      />
   )
}

interface RowProps {
   item: CodeColumn
   saving: boolean
   onPatch: (id: string, patch: Partial<CodeColumn>) => void
   onSave: (item: CodeColumn) => void
   onDelete: (item: CodeColumn) => void
}

function LimitsCell({ item }: Readonly<{ item: CodeColumn }>) {
   return (
      <div className="space-y-0.5 text-2xs leading-5 text-muted-foreground">
         <div>
            {codesT(MIN_ORDER_SHORT, {
               amount: nf.format(item.minOrderAmount),
            })}
         </div>
         <div>
            {codesT(MAX_USES_SHORT, { count: String(item.maxUsesPerUser) })}
         </div>
      </div>
   )
}

function CodeIdentity({ item }: Readonly<{ item: CodeColumn }>) {
   return (
      <>
         <strong dir="ltr" className="font-semibold tracking-normal">
            {item.code}
         </strong>
         {item.description ? (
            <span className="block truncate text-2xs font-normal text-muted-foreground">
               {item.description}
            </span>
         ) : null}
      </>
   )
}

function PercentInput({
   item,
   saving,
   onPatch,
}: Readonly<Pick<RowProps, 'item' | 'saving' | 'onPatch'>>) {
   return (
      <ControlInput
         aria-label={codesT(PERCENT_ARIA, { code: item.code })}
         type="number"
         min={1}
         max={100}
         value={item.percent}
         disabled={saving}
         onChange={(event) => {
            onPatch(item.id, { percent: Number(event.target.value) })
         }}
         className="h-9 w-16 rounded-md border border-border bg-background px-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      />
   )
}

function StockInput({
   item,
   saving,
   onPatch,
}: Readonly<Pick<RowProps, 'item' | 'saving' | 'onPatch'>>) {
   return (
      <ControlInput
         aria-label={codesT(STOCK_ARIA, { code: item.code })}
         type="number"
         min={0}
         value={item.stock}
         disabled={saving}
         onChange={(event) => {
            onPatch(item.id, { stock: Number(event.target.value) })
         }}
         className="h-9 w-20 rounded-md border border-border bg-background px-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      />
   )
}

function RowActions({
   item,
   saving,
   onSave,
   onDelete,
}: Readonly<Omit<RowProps, 'onPatch'>>) {
   const inUse = item.orders > 0

   return (
      <div className="flex flex-wrap items-center gap-1">
         <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            title={codesT(SAVE)}
            aria-label={codesT(SAVE)}
            disabled={saving}
            onClick={() => {
               onSave(item)
            }}
         >
            <SaveIcon className="h-4 w-4" aria-hidden="true" />
         </Button>
         <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:text-destructive"
            title={inUse ? codesT(ERR_IN_USE) : codesT(DELETE_2)}
            aria-label={codesT(DELETE_2)}
            disabled={saving || inUse}
            onClick={() => {
               onDelete(item)
            }}
         >
            <Trash2Icon className="h-4 w-4" aria-hidden="true" />
         </Button>
      </div>
   )
}

export function CodesTable({
   data,
   hasActiveFilters = false,
}: Readonly<CodesTableProps>) {
   const router = useRouter()
   /* Re-syncs after router.refresh() sends fresh server data — adjusting
      state during render is the sanctioned alternative to an effect. */
   const [rows, setRows] = useSyncedState(data)
   const [saving, setSaving] = useState(false)
   const [deleteTarget, setDeleteTarget] = useState<CodeColumn | null>(null)

   const patchLocal = (id: string, patch: Partial<CodeColumn>) => {
      setRows((items) =>
         items.map((item) => (item.id === id ? { ...item, ...patch } : item))
      )
   }

   const save = async (item: CodeColumn) => {
      setSaving(true)
      try {
         const formatApiAdminCodesLine315 = () => {
            const formatted = `/api/admin/codes/${item.id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminCodesLine315(), {
            method: HTTP_PATCH_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               percent: item.percent,
               stock: item.stock,
               description: item.description,
               minOrderAmount: item.minOrderAmount,
               maxUsesPerUser: item.maxUsesPerUser,
            }),
         })
         if (!response.ok) {
            toast.error(codesT(ERR_SAVE_FAILED))
            return
         }
         toast.success(codesT(SAVED_SUCCESS))
         router.refresh()
      } catch {
         toast.error(codesT(ERR_SAVE_FALLBACK))
      } finally {
         setSaving(false)
      }
   }

   const confirmDelete = async (target: CodeColumn) => {
      setSaving(true)
      try {
         const formatApiAdminCodesLine342 = () => {
            const formatted = `/api/admin/codes/${target.id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminCodesLine342(), {
            method: HTTP_DELETE_METHOD,
         })
         if (!response.ok) {
            const result = (await response.json().catch(() => null)) as {
               message?: string
            } | null

            toast.error(
               result?.message === DISCOUNT_CODE_IN_USE_2
                  ? codesT(ERR_IN_USE)
                  : codesT(ERR_DELETE_FAILED)
            )
            return
         }
         toast.success(codesT(DELETED_SUCCESS))
         router.refresh()
      } catch {
         toast.error(codesT(ERR_DELETE_FALLBACK))
      } finally {
         setSaving(false)
         setDeleteTarget(null)
      }
   }

   if (rows.length === 0) {
      return <AdminTableEmptyState hasActiveFilters={hasActiveFilters} />
   }

   const shared = { saving }

   return (
      <>
         {/* Desktop / tablet table */}
         <div className="bg-card hidden max-w-full min-w-0 overflow-x-auto rounded-lg border border-border md:block">
            <table className="w-full min-w-200 text-sm">
               <thead className="bg-secondary/50">
                  <tr>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_CODE)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_PERCENT)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_STOCK)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_LIMITS)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_ORDERS)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_VALIDITY)}
                     </th>
                     <th
                        scope="col"
                        className="px-3 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_STATUS)}
                     </th>
                     <th
                        scope="col"
                        className="sticky end-0 z-10 w-28 min-w-28 border-s border-border bg-secondary px-2 py-2.5 text-start text-2xs font-semibold text-muted-foreground"
                     >
                        {codesT(COL_ACTIONS)}
                     </th>
                  </tr>
               </thead>
               <tbody className="divide-y divide-border">
                  {rows.map((item) => (
                     <tr
                        key={item.id}
                        className="group align-middle transition-colors hover:bg-muted/40"
                     >
                        <td className="max-w-48 px-3 py-2">
                           <CodeIdentity item={item} />
                        </td>
                        <td className="px-3 py-2">
                           <PercentInput
                              item={item}
                              onPatch={patchLocal}
                              {...shared}
                           />
                        </td>
                        <td className="px-3 py-2">
                           <StockInput
                              item={item}
                              onPatch={patchLocal}
                              {...shared}
                           />
                        </td>
                        <td className="px-3 py-2">
                           <LimitsCell item={item} />
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                           {nf.format(item.orders)}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-2xs tabular-nums text-muted-foreground">
                           {item.validity}
                        </td>
                        <td className="px-3 py-2">
                           <StatusPill status={item.status} />
                        </td>
                        <td className="sticky end-0 z-10 w-28 min-w-28 border-s border-border bg-card group-hover:bg-secondary px-2 py-2">
                           <RowActions
                              item={item}
                              onSave={(target) => {
                                 void save(target)
                              }}
                              onDelete={setDeleteTarget}
                              {...shared}
                           />
                        </td>
                     </tr>
                  ))}
               </tbody>
            </table>
         </div>

         {/* Mobile cards */}
         <ul className="grid grid-cols-1 gap-2 md:hidden">
            {rows.map((item) => (
               <li
                  key={item.id}
                  className="min-w-0 rounded-lg border border-border bg-card p-3"
               >
                  <div className="flex items-start justify-between gap-2">
                     <CodeIdentity item={item} />
                     <StatusPill status={item.status} />
                  </div>
                  <p className="mt-1 text-2xs whitespace-nowrap tabular-nums text-muted-foreground">
                     {item.validity}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2">
                     <div className="flex items-center gap-2">
                        <PercentInput
                           item={item}
                           onPatch={patchLocal}
                           {...shared}
                        />
                        <StockInput
                           item={item}
                           onPatch={patchLocal}
                           {...shared}
                        />
                     </div>
                     <RowActions
                        item={item}
                        onSave={(target) => {
                           void save(target)
                        }}
                        onDelete={setDeleteTarget}
                        {...shared}
                     />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-2xs text-muted-foreground">
                     <LimitsCell item={item} />
                     <span className="tabular-nums">
                        {codesT(COL_ORDERS)}
                        {runtimeT('textLine478')}
                        {nf.format(item.orders)}
                     </span>
                  </div>
               </li>
            ))}
         </ul>

         {deleteTarget ? (
            <AlertModal
               isOpen
               onClose={() => {
                  setDeleteTarget(null)
               }}
               onConfirm={() => {
                  void confirmDelete(deleteTarget)
               }}
               loading={saving}
            />
         ) : null}
      </>
   )
}
