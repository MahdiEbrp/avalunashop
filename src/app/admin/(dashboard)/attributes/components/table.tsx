'use client'

import { AdminEmptyState } from '@/components/admin/shared/empty-state'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import {
   Table,
   TableBody,
   TableCell,
   TableHead,
   TableHeader,
   TableRow,
} from '@/components/admin/ui/table'
import { hasOptions } from '@/lib/admin/attributes'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { PencilIcon, SearchXIcon, SlidersHorizontalIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_ATTRIBUTES = 'adminAttributes' as const
const NO_RESULTS = 'no-results' as const
const NO_DATA = 'no-data' as const
const OUTLINE = 'outline' as const
const DEFAULT = 'default' as const
const ADMIN_ATTRIBUTES_2 = '/admin/attributes' as const
const ADMIN_ATTRIBUTES_NEW = '/admin/attributes/new' as const
const TYPE_TEXT = 'typeTEXT' as const
const EMPTY_VALUE_MARKER = '—' as const

export interface AttributeColumn {
   id: string
   name: string
   key: string
   type: string
   unit: string | null
   groupName: string | null
   options: number
   products: number
   isActive: boolean
   isRequired: boolean
}

const t = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_ATTRIBUTES,
})

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

const TYPE_KEYS = {
   TEXT: 'typeTEXT',
   NUMBER: 'typeNUMBER',
   BOOLEAN: 'typeBOOLEAN',
   SINGLE_SELECT: 'typeSINGLE_SELECT',
   MULTI_SELECT: 'typeMULTI_SELECT',
   COLOR: 'typeCOLOR',
   DATE: 'typeDATE',
} as const satisfies Record<string, string>

function AdminTableEmptyState({
   hasActiveFilters,
}: Readonly<{ hasActiveFilters: boolean }>) {
   return (
      <AdminEmptyState
         icon={hasActiveFilters ? SearchXIcon : SlidersHorizontalIcon}
         title={hasActiveFilters ? t('noMatchesTitle') : t('emptyTitle')}
         description={
            hasActiveFilters ? t('noMatchesDescription') : t('emptyDescription')
         }
         variant={hasActiveFilters ? NO_RESULTS : NO_DATA}
         action={
            <Button
               asChild
               size="sm"
               variant={hasActiveFilters ? OUTLINE : DEFAULT}
            >
               <Link
                  href={
                     hasActiveFilters
                        ? ADMIN_ATTRIBUTES_2
                        : ADMIN_ATTRIBUTES_NEW
                  }
               >
                  {hasActiveFilters ? t('emptyClear') : t('addNew')}
               </Link>
            </Button>
         }
      />
   )
}
function AttributeStatus({
   attribute,
}: Readonly<{ attribute: AttributeColumn }>) {
   return (
      <div className="flex flex-wrap gap-1">
         {attribute.isActive ? (
            <Badge tone="success">{t('statusActive')}</Badge>
         ) : (
            <Badge tone="outline">{t('statusArchived')}</Badge>
         )}
         {attribute.isRequired ? (
            <Badge tone="outline">{t('statusRequired')}</Badge>
         ) : null}
      </div>
   )
}

function AttributeEdit({
   attribute,
}: Readonly<{ attribute: AttributeColumn }>) {
   const formatAdminAttributesAttributeId = () => {
      const formatted = `/admin/attributes/${attribute.id}` as const
      return formatted
   }
   const formatTActionsEditAttributeName = () => {
      const formatted = `${t('actionsEdit')} ${attribute.name}` as const
      return formatted
   }
   return (
      <Button
         size="icon"
         variant="ghost"
         className="text-muted-foreground hover:text-foreground max-md:min-h-11 max-md:min-w-11"
         asChild
      >
         <Link
            href={formatAdminAttributesAttributeId()}
            aria-label={formatTActionsEditAttributeName()}
            title={t('actionsEdit')}
         >
            <PencilIcon className="h-4 w-4" aria-hidden="true" />
         </Link>
      </Button>
   )
}

interface AttributeTableProps {
   data: AttributeColumn[]
   hasActiveFilters?: boolean
}

export function AttributeTable({
   data,
   hasActiveFilters = false,
}: Readonly<AttributeTableProps>) {
   if (data.length === 0) {
      return <AdminTableEmptyState hasActiveFilters={hasActiveFilters} />
   }

   return (
      <div className="max-w-full min-w-0 overflow-hidden rounded-xl border border-border bg-card">
         <div className="hidden max-w-full min-w-0 md:block">
            <Table>
               <TableHeader>
                  <TableRow>
                     <TableHead>{t('colName')}</TableHead>
                     <TableHead>{t('colType')}</TableHead>
                     <TableHead>{t('colGroup')}</TableHead>
                     <TableHead>{t('colOptions')}</TableHead>
                     <TableHead>{t('colUsage')}</TableHead>
                     <TableHead>{t('colStatus')}</TableHead>
                     <TableHead className="w-16">
                        <span className="sr-only">{t('colActions')}</span>
                     </TableHead>
                  </TableRow>
               </TableHeader>
               <TableBody>
                  {data.map((attribute) => {
                     const formatAttributeUnit = () => {
                        const formatted = ` (${attribute.unit})` as const
                        return formatted
                     }
                     return (
                        <TableRow key={attribute.id}>
                           <TableCell className="max-w-56">
                              <div className="flex min-w-0 flex-col">
                                 <span
                                    className="truncate text-sm font-medium text-foreground"
                                    title={attribute.name}
                                 >
                                    {attribute.name}
                                 </span>
                                 {/* The key is the immutable machine name; it is
                              shown small because it is a reference, not a
                              label. */}
                                 <span
                                    dir="ltr"
                                    className="truncate text-2xs text-muted-foreground"
                                    title={attribute.key}
                                 >
                                    {attribute.key}
                                 </span>
                              </div>
                           </TableCell>
                           <TableCell className="text-xs text-muted-foreground">
                              {t(
                                 TYPE_KEYS[
                                    attribute.type as keyof typeof TYPE_KEYS
                                 ] ?? TYPE_TEXT
                              )}
                              {attribute.unit ? formatAttributeUnit() : null}
                           </TableCell>
                           <TableCell className="max-w-40 truncate text-xs text-muted-foreground">
                              {attribute.groupName ?? t('noGroup')}
                           </TableCell>
                           <TableCell className="text-xs tabular-nums text-muted-foreground">
                              {hasOptions(attribute.type)
                                 ? nf.format(attribute.options)
                                 : EMPTY_VALUE_MARKER}
                           </TableCell>
                           <TableCell className="text-xs tabular-nums text-muted-foreground">
                              {t('usageProducts', {
                                 count: nf.format(attribute.products),
                              })}
                           </TableCell>
                           <TableCell>
                              <AttributeStatus attribute={attribute} />
                           </TableCell>
                           <TableCell>
                              <AttributeEdit attribute={attribute} />
                           </TableCell>
                        </TableRow>
                     )
                  })}
               </TableBody>
            </Table>
         </div>
         <ul className="grid grid-cols-1 gap-2 p-2 md:hidden">
            {data.map((attribute) => {
               const formatAdminAttributesAttributeId = () => {
                  const formatted = `/admin/attributes/${attribute.id}` as const
                  return formatted
               }
               return (
                  <li
                     key={attribute.id}
                     className="min-w-0 rounded-lg border border-border bg-card p-3"
                  >
                     <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                           <Link
                              href={formatAdminAttributesAttributeId()}
                              className="break-words font-semibold text-foreground hover:underline"
                           >
                              {attribute.name}
                           </Link>
                           <p
                              dir="ltr"
                              className="break-all text-xs text-muted-foreground"
                           >
                              {attribute.key}
                           </p>
                        </div>
                        <AttributeEdit attribute={attribute} />
                     </div>
                     <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>
                           {t(
                              TYPE_KEYS[
                                 attribute.type as keyof typeof TYPE_KEYS
                              ] ?? TYPE_TEXT
                           )}
                        </span>
                        <span>{attribute.groupName ?? t('noGroup')}</span>
                        <span>
                           {t('usageProducts', {
                              count: nf.format(attribute.products),
                           })}
                        </span>
                     </div>
                     <div className="mt-2">
                        <AttributeStatus attribute={attribute} />
                     </div>
                  </li>
               )
            })}
         </ul>
      </div>
   )
}
