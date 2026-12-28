import { ExportMenu } from '@/components/admin/shared/export-menu'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { Button } from '@/components/admin/ui/button'
import {
   ATTRIBUTES_PAGE_SIZE,
   type AttributesSearchParams,
   buildAttributeWhere,
   buildAttributesPageUrl,
   getAttributeOrderBy,
   hasActiveAttributeFilters,
   parseAttributesQuery,
} from '@/lib/admin/attributes'
import { clampPage, totalPagesFor } from '@/lib/admin/list-query'
import { ATTRIBUTE_TYPES } from '@/lib/attributes'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   ListOrderedIcon,
   PlusIcon,
   ShapesIcon,
   SlidersHorizontalIcon,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'

import { AttributeFilters } from './components/filters'
import { type AttributeColumn, AttributeTable } from './components/table'

const CONTRACT_ATTRIBUTES = 'attributes' as const

const SORT_ASCENDING = 'asc' as const
const CONTRACT_EXPORTCOUNT = 'exportCount' as const
const CONTRACT_XLSX = 'xlsx' as const
const CONTRACT_CSV_SEMICOLON = 'csv-semicolon' as const
const CONTRACT_CSV = 'csv' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_ACTIVE = 'active' as const
const STATUS_SUCCESS = 'success' as const
const CONTRACT_REQUIRED = 'required' as const
const CONTRACT_ARCHIVED = 'archived' as const
const STATUS_WARNING = 'warning' as const
const DEFAULT_VARIANT = 'default' as const
const DEFINITION_ID = 'definitionId' as const
const PRODUCT_ID = 'productId' as const

export const dynamic = 'force-dynamic'

export default async function AttributesPage({
   searchParams,
}: Readonly<{
   searchParams?: Promise<AttributesSearchParams>
}>) {
   await requireAdminPagePermission(CONTRACT_ATTRIBUTES)
   const params = (await searchParams) ?? {}
   const query = parseAttributesQuery(params, ATTRIBUTE_TYPES)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminAttributes)
   const commonT = await getTranslations(MESSAGE_NAMESPACE.common)
   const where = buildAttributeWhere(query)

   /* Count first, then clamp: `skip` from the raw URL page is how
      `?page=999` rendered an empty table captioned past the end. */
   const filteredCount = await prisma.attributeDefinition.count({ where })
   const page = clampPage(query.page, filteredCount, ATTRIBUTES_PAGE_SIZE)

   const [
      totalAttributes,
      activeAttributes,
      requiredAttributes,
      archivedAttributes,
      attributes,
      groups,
   ] = await Promise.all([
      prisma.attributeDefinition.count(),
      prisma.attributeDefinition.count({ where: { isActive: true } }),
      prisma.attributeDefinition.count({ where: { isRequired: true } }),
      prisma.attributeDefinition.count({ where: { isActive: false } }),
      prisma.attributeDefinition.findMany({
         where,
         select: {
            id: true,
            name: true,
            key: true,
            type: true,
            unit: true,
            isActive: true,
            isRequired: true,
            group: { select: { id: true, name: true } },
            _count: {
               select: { options: true, values: true },
            },
         },
         skip: (page - 1) * ATTRIBUTES_PAGE_SIZE,
         take: ATTRIBUTES_PAGE_SIZE,
         orderBy: getAttributeOrderBy(query.sort),
      }),
      /* The filter needs every group, not just the ones on this page. */
      prisma.attributeGroup.findMany({
         select: { id: true, name: true },
         orderBy: [{ sortOrder: SORT_ASCENDING }, { name: SORT_ASCENDING }],
      }),
   ])

   const totalPages = totalPagesFor(filteredCount, ATTRIBUTES_PAGE_SIZE)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

   /* «محصول» means distinct products: a multi-select attribute writes one
      value row per chosen option, so `_count.values` counts assignments and
      can exceed the shop's whole catalogue. Grouping by (definition,
      product) collapses those rows before counting. */
   const distinctPairs = await prisma.productAttributeValue.groupBy({
      by: [DEFINITION_ID, PRODUCT_ID],
      where: {
         definitionId: { in: attributes.map((attribute) => attribute.id) },
      },
   })
   const distinctProducts = new Map<string, number>()
   for (const pair of distinctPairs) {
      distinctProducts.set(
         pair.definitionId,
         (distinctProducts.get(pair.definitionId) ?? 0) + 1
      )
   }

   const columns: AttributeColumn[] = attributes.map((attribute) => ({
      id: attribute.id,
      name: attribute.name,
      key: attribute.key,
      type: attribute.type,
      unit: attribute.unit,
      groupName: attribute.group?.name ?? null,
      options: attribute._count.options,
      products: distinctProducts.get(attribute.id) ?? 0,
      isActive: attribute.isActive,
      isRequired: attribute.isRequired,
   }))

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('pageTitle')}
            description={t('pageDescription')}
            actions={
               <div className="flex flex-wrap gap-2">
                  <ExportMenu
                     count={filteredCount}
                     endpoint="/api/admin/attributes/export"
                     filename="attributes.csv"
                     label={commonT(CONTRACT_EXPORTCOUNT, {
                        count: nf.format(filteredCount),
                     })}
                     formats={[
                        CONTRACT_XLSX,
                        CONTRACT_CSV_SEMICOLON,
                        CONTRACT_CSV,
                     ]}
                     params={params}
                  />
                  <Button type="button" variant="outline" asChild>
                     <Link href="/admin/attributes/groups">
                        <ShapesIcon
                           className="me-2 h-4 w-4"
                           aria-hidden="true"
                        />
                        {t('manageGroups')}
                     </Link>
                  </Button>
                  <Button type="button" asChild>
                     <Link href="/admin/attributes/new">
                        <PlusIcon className="me-2 h-4 w-4" aria-hidden="true" />
                        {t('addNew')}
                     </Link>
                  </Button>
               </div>
            }
         />

         <AdminStats
            items={[
               {
                  id: CONTRACT_TOTAL,
                  label: t('statsTotal'),
                  value: nf.format(totalAttributes),
                  icon: SlidersHorizontalIcon,
               },
               {
                  id: CONTRACT_ACTIVE,
                  label: t('statsActive'),
                  value: nf.format(activeAttributes),
                  tone: STATUS_SUCCESS,
                  icon: ListOrderedIcon,
               },
               {
                  id: CONTRACT_REQUIRED,
                  label: t('statsRequired'),
                  value: nf.format(requiredAttributes),
                  icon: ShapesIcon,
               },
               {
                  id: CONTRACT_ARCHIVED,
                  label: t('statsArchived'),
                  value: nf.format(archivedAttributes),
                  tone:
                     archivedAttributes > 0 ? STATUS_WARNING : DEFAULT_VARIANT,
                  icon: SlidersHorizontalIcon,
               },
            ]}
         />

         <AttributeFilters groups={groups} />

         <AttributeTable
            data={columns}
            hasActiveFilters={hasActiveAttributeFilters(query)}
         />

         {filteredCount > 0 ? (
            <div className="flex items-center justify-between text-sm">
               <span className="text-muted-foreground">
                  {t('pageOf', {
                     page: nf.format(page),
                     total: nf.format(totalPages),
                  })}
               </span>
               <div className="flex gap-2">
                  {page > 1 ? (
                     <Link
                        className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        href={buildAttributesPageUrl(query, {
                           page: page - 1,
                        })}
                     >
                        {t('previousPage')}
                     </Link>
                  ) : null}
                  {page < totalPages ? (
                     <Link
                        className="rounded-lg border border-border px-3 py-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        href={buildAttributesPageUrl(query, {
                           page: page + 1,
                        })}
                     >
                        {t('nextPage')}
                     </Link>
                  ) : null}
               </div>
            </div>
         ) : null}
      </div>
   )
}
