'use client'

import { SpecIcon } from '@/components/product/spec-icon'
import { isDraftFilled } from '@/lib/attribute-inputs'
import type {
   AdminAttributeDefinition,
   AttributeDraft,
} from '@/lib/product-wizard'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'

import { AttributeValueInput } from './attribute-fields'

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_products_productId_components_steps_step_specs' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The definition flag OR any required link that survived the API's
 * inheritance filter.
 *
 * The API only returns attributes that *apply* to the selected categories —
 * own links, inherited ones and globals — so a link whose `categoryId` is not
 * in the selection is inherited from an ancestor, and its `isRequired` still
 * counts. Testing `categoryIds.includes(...)` here would drop a requirement
 * the server gate enforces.
 */
export function isDefinitionRequired(
   definition: AdminAttributeDefinition
): boolean {
   return (
      definition.isRequired ||
      definition.categories.some((link) => link.isRequired)
   )
}

/**
 * The category a row came from, when it was not linked to the product's own
 * category — the «از دستهٔ …» badge.
 *
 * Returns `null` for a direct link and for a global: the first needs no
 * explanation, and a global was not inherited from any one category.
 */
function inheritedFrom(
   definition: AdminAttributeDefinition,
   categoryIds: string[]
): string | null {
   if (definition.isGlobal === true) return null
   if (definition.categories.length === 0) return null
   if (
      definition.categories.some((link) =>
         categoryIds.includes(link.categoryId)
      )
   ) {
      return null
   }

   return (
      definition.categoryLabels?.find(
         (link) => !categoryIds.includes(link.categoryId)
      )?.title ?? null
   )
}

/**
 * One spec field: icon (for structured presets), name, required/filled/
 * inherited badges, and the type-appropriate value control — select presets
 * are one tap per value via `OptionChips`.
 */
export function SpecDefinitionRow({
   definition,
   draft,
   categoryIds,
   disabled,
   onPatch,
}: Readonly<{
   definition: AdminAttributeDefinition
   draft: AttributeDraft | undefined
   categoryIds: string[]
   disabled: boolean
   onPatch: (patch: Partial<AttributeDraft>) => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const inherited = inheritedFrom(definition, categoryIds)

   return (
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0">
         <span className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
            <SpecIcon specKey={definition.key} />
            {definition.name}
            {isDefinitionRequired(definition) ? (
               <span className="rounded-full bg-digikala-soft px-1.5 py-0.5 text-xs text-digikala">
                  {t('requiredBadge')}
               </span>
            ) : null}
            {isDraftFilled(draft) ? (
               <span className="text-xs text-digikala" title={t('filledBadge')}>
                  {/* Decorative: the row's own aria-label carries the same
                      fact, so a screen reader reading «✓» adds nothing. */}
                  <span aria-hidden="true">{runtimeT('textLine338')}</span>
                  <span className="sr-only">{t('filledBadge')}</span>
               </span>
            ) : null}
            {inherited ? (
               <span className="rounded-full bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  {t('inheritedFromBadge', { category: inherited })}
               </span>
            ) : null}
         </span>
         <AttributeValueInput
            definition={definition}
            draft={draft}
            disabled={disabled}
            onPatch={onPatch}
         />
      </div>
   )
}
