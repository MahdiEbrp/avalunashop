'use client'

import { ButtonBase } from '@/components/ui/button-base'
import {
   ROLE_MATRIX,
   ROLE_RANK,
   isSensitiveRole,
   type Section,
} from '@/lib/permissions'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { CheckIcon, LockIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import * as React from 'react'

/**
 * One role as a rich card: name, rank, what it can do in plain Persian, its
 * key permission sections as chips, and a sensitive-lock badge when the
 * actor may not grant it. Shared by the invite form (single choice) and the
 * edit-access panel (checkboxes) so a role never reads as a bare name in one
 * place and a description in the other.
 */
export const ROLE_LABELS = {
   owner: 'role_owner',
   admin: 'role_admin',
   seller: 'role_seller',
   sales: 'role_sales',
   catalog: 'role_catalog',
   warehouse: 'role_warehouse',
   support: 'role_support',
} as const

export type SystemRole = keyof typeof ROLE_LABELS

const ROLE_DESCRIPTIONS = {
   owner: 'accessSectionsOwner',
   admin: 'accessSectionsAdmin',
   seller: 'accessSectionsSeller',
   sales: 'accessSectionsSales',
   catalog: 'accessSectionsCatalog',
   warehouse: 'accessSectionsWarehouse',
   support: 'accessSectionsSupport',
} as const

const SECTION_LABELS: Record<Section, string> = {
   orders: 'section_orders',
   payments: 'section_payments',
   codes: 'section_codes',
   products: 'section_products',
   categories: 'section_categories',
   brands: 'section_brands',
   attributes: 'section_attributes',
   'attribute-groups': 'section_attributeGroups',
   banners: 'section_banners',
   stories: 'section_stories',
   blogs: 'section_blogs',
   'contact-inquiries': 'section_contactInquiries',
   users: 'section_users',
   'shipping-methods': 'section_shippingMethods',
   'tax-rates': 'section_taxRates',
   'payment-providers': 'section_paymentProviders',
   settings: 'section_settings',
   tickets: 'section_tickets',
   media: 'section_media',
   inventory: 'section_inventory',
   seo: 'section_seo',
}

const MAX_CHIPS = 6
const LEVEL_WEIGHT = { delete: 2, write: 1, read: 0 } as const

/** Key sections first: delete/write grants before read-only ones. */
function keySections(roleId: string): Section[] {
   const grants = ROLE_MATRIX[roleId] ?? {}
   return (Object.entries(grants) as [Section, keyof typeof LEVEL_WEIGHT][])
      .toSorted((a, b) => LEVEL_WEIGHT[b[1]] - LEVEL_WEIGHT[a[1]])
      .map(([section]) => section)
}

export function RoleCard({
   roleId,
   selected,
   locked,
   lockReason,
   onSelect,
   control,
}: Readonly<{
   roleId: string
   selected: boolean
   locked: boolean
   /** Why this actor cannot grant it, shown under the description. */
   lockReason?: string
   /** Single-choice mode (invite): the whole card is the button. */
   onSelect?: () => void
   /** Multi-choice mode (edit access): a checkbox rendered at the start. */
   control?: React.ReactNode
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const role = roleId as SystemRole
   const sections = keySections(roleId)
   const shown = sections.slice(0, MAX_CHIPS)
   const extra = sections.length - shown.length
   const sensitive = isSensitiveRole(roleId)

   const body = (
      <>
         <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold">
               {t(ROLE_LABELS[role])}
            </span>
            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-2xs text-muted-foreground">
               {t('roleRank', { rank: ROLE_RANK[roleId] ?? 0 })}
            </span>
            {sensitive ? (
               <span className="flex items-center gap-1 rounded-full bg-tone-warning/15 px-1.5 py-0.5 text-2xs font-medium text-tone-warning">
                  <LockIcon className="size-3" aria-hidden />
                  {t('roleSensitiveBadge')}
               </span>
            ) : null}
            {selected ? (
               <CheckIcon
                  className="ms-auto size-4 text-primary"
                  aria-hidden
               />
            ) : null}
         </span>
         <span className="mt-1 block text-xs leading-5 text-muted-foreground">
            {t(ROLE_DESCRIPTIONS[role])}
         </span>
         <span className="mt-2 flex flex-wrap gap-1">
            {shown.map((section) => (
               <span
                  key={section}
                  className="rounded-full bg-secondary/70 px-1.5 py-0.5 text-2xs text-muted-foreground"
               >
                  {t(SECTION_LABELS[section] as never)}
               </span>
            ))}
            {extra > 0 ? (
               <span className="rounded-full bg-secondary/70 px-1.5 py-0.5 text-2xs text-muted-foreground">
                  {t('roleMoreSections', { count: extra })}
               </span>
            ) : null}
         </span>
         {locked && lockReason ? (
            <span className="mt-1.5 flex items-center gap-1 text-xs text-tone-warning">
               <LockIcon className="size-3" aria-hidden />
               {lockReason}
            </span>
         ) : null}
      </>
   )

   const className = cn(
      'block w-full rounded-xl bg-muted/50 p-3 text-start transition-colors',
      selected && 'bg-accent',
      locked && 'opacity-60'
   )

   if (onSelect) {
      return (
         <ButtonBase
            type="button"
            disabled={locked}
            aria-pressed={selected}
            onClick={onSelect}
            className={cn(className, locked && 'cursor-not-allowed')}
         >
            {body}
         </ButtonBase>
      )
   }

   return (
      <span className={cn(className, 'flex items-start gap-3')}>
         {control}
         <span className="min-w-0 flex-1">{body}</span>
      </span>
   )
}
