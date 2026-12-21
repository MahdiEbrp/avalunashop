'use client'

import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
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
import messages from '@/message/fa.json'
import { PencilIcon, SearchXIcon, SlidersHorizontalIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Link from 'next/link'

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
   locale: 'fa',
   messages,
   namespace: 'adminAttributes',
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
         variant={hasActiveFilters ? 'no-results' : 'no-data'}
         action={
            <Button
               asChild
               size="sm"
               variant={hasActiveFilters ? 'outline' : 'default'}
            >
               <Link
                  href={
                     hasActiveFilters
                        ? '/admin/attributes'
                        : '/admin/attributes/new'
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
   return (
      <Button
         size="icon"
         variant="ghost"
         className="text-muted-foreground hover:text-foreground max-md:min-h-11 max-md:min-w-11"
         asChild
      >
         <Link
            href={`/admin/attributes/${attribute.id}`}
            aria-label={`${t('actionsEdit')} ${attribute.name}`}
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
      <div className="overflow-hidden rounded-xl border border-border bg-card">
         <div className="hidden md:block">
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
                  {data.map((attribute) => (
                     <TableRow key={attribute.id}>
                        <TableCell>
                           <div className="flex flex-col">
                              <span className="text-sm font-medium text-foreground">
                                 {attribute.name}
                              </span>
                              {/* The key is the immutable machine name; it is
                              shown small because it is a reference, not a
                              label. */}
                              <span
                                 dir="ltr"
                                 className="text-2xs text-muted-foreground"
                              >
                                 {attribute.key}
                              </span>
                           </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                           {t(
                              TYPE_KEYS[
                                 attribute.type as keyof typeof TYPE_KEYS
                              ] ?? 'typeTEXT'
                           )}
                           {attribute.unit ? ` (${attribute.unit})` : null}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                           {attribute.groupName ?? t('noGroup')}
                        </TableCell>
                        <TableCell className="text-xs tabular-nums text-muted-foreground">
                           {hasOptions(attribute.type)
                              ? nf.format(attribute.options)
                              : '—'}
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
                  ))}
               </TableBody>
            </Table>
         </div>
         <ul className="grid gap-2 p-2 md:hidden">
            {data.map((attribute) => (
               <li
                  key={attribute.id}
                  className="rounded-lg border border-border bg-card p-3"
               >
                  <div className="flex items-start justify-between gap-2">
                     <div className="min-w-0">
                        <Link
                           href={`/admin/attributes/${attribute.id}`}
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
                           ] ?? 'typeTEXT'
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
            ))}
         </ul>
      </div>
   )
}
