'use client'

import { Button } from '@/components/admin/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { requiredProgress } from '@/lib/attribute-inputs'
import { missingRequiredAttributeNames } from '@/lib/attributes'
import { draftsToSubmit, orphanDrafts } from '@/lib/orphan-attribute-drafts'
import type {
   AdminAttributeDefinition,
   AttributeDraft,
   OptionAxisDraft,
} from '@/lib/product-wizard'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { specPresetRank } from '@/lib/spec-presets'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { Plus } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useEffect, useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'
import { AttributeCreateDialog } from './attribute-create-dialog'
import { applyDraftPatch } from './lib/attribute-form-logic'
import { SpecDefinitionRow, isDefinitionRequired } from './spec-definition-row'
import { SpecPresetsRow } from './spec-presets-row'

const CATEGORY_IDS = 'categoryIds' as const
const COMMA_SEPARATOR = ',' as const
const LOADING = 'loading' as const
const ATTRIBUTE_FETCH_FAILED_2 = 'ATTRIBUTE_FETCH_FAILED' as const
const READY = 'ready' as const
const ERROR = 'error' as const
const ATTRIBUTES = 'attributes' as const
const OPTIONS = 'options' as const
const RETRY = 'retry' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_products_productId_components_steps_step_specs' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

interface StepSpecsProps {
   form: UseFormReturn<ProductFormValues>
   disabled: boolean
   /** Jump back to the organization step when no category is chosen yet. */
   onSelectCategory?: () => void
}

interface FetchState {
   /** `<categoryIds>#<reloadKey>` — stale keys render as "loading" again. */
   key: string
   status: 'loading' | 'ready' | 'error'
   definitions: AdminAttributeDefinition[]
}

/**
 * Definitions grouped into their «مشخصات فنی» sections for display.
 *
 * Known presets sort in catalog order inside their section (جنس first,
 * اصالت last); hand-made specs keep the API's name order after them.
 * Ungrouped definitions land in a final section — the same bucket the PDP
 * calls «سایر مشخصات» — so the form and the product page agree.
 */
function specSections(
   definitions: AdminAttributeDefinition[],
   otherTitle: string
): {
   title: string
   sortOrder: number
   definitions: AdminAttributeDefinition[]
}[] {
   const ordered = [...definitions].toSorted(
      (a, b) => specPresetRank(a.key) - specPresetRank(b.key)
   )
   const sections = new Map<
      string,
      {
         title: string
         sortOrder: number
         definitions: AdminAttributeDefinition[]
      }
   >()
   for (const definition of ordered) {
      const title = definition.group?.name ?? otherTitle
      const existing = sections.get(title)
      if (existing) {
         existing.definitions.push(definition)
      } else {
         sections.set(title, {
            title,
            sortOrder: definition.group?.sortOrder ?? Number.MAX_SAFE_INTEGER,
            definitions: [definition],
         })
      }
   }
   return [...sections.values()].toSorted((a, b) => a.sortOrder - b.sortOrder)
}

/**
 * «مشخصات محصول» — the descriptive fields.
 *
 * Variants moved to their own step in the same change: an axis describes how
 * many SKUs exist, which is a different question from what the product *is*,
 * and mixing them meant an edit to one silently regenerated the other.
 */
export function StepSpecs({
   form,
   disabled,
   onSelectCategory,
}: Readonly<StepSpecsProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const categoryIds = form.watch(CATEGORY_IDS)
   const categoryKey = categoryIds.join(COMMA_SEPARATOR)
   const [reloadKey, setReloadKey] = useState(0)
   const [fetchState, setFetchState] = useState<FetchState>({
      key: '',
      status: LOADING,
      definitions: [],
   })

   /* The dialog owns its own draft; this step only tracks whether it is up. */
   const [dialogOpen, setDialogOpen] = useState(false)

   useEffect(() => {
      if (!categoryKey) return
      const key = `${categoryKey}#${String(reloadKey)}`
      let cancelled = false
      const formatApiAdminAttributesCategoryIdsLine125 = () => {
         const formatted =
            `/api/admin/attributes?categoryIds=${encodeURIComponent(categoryKey)}` as const
         return formatted
      }
      fetch(formatApiAdminAttributesCategoryIdsLine125(), {
         cache: FETCH_CACHE_NO_STORE,
      })
         .then(async (response) => {
            if (!response.ok) throw new Error(ATTRIBUTE_FETCH_FAILED_2)
            const data = (await response.json()) as AdminAttributeDefinition[]
            if (!cancelled) {
               setFetchState({ key, status: READY, definitions: data })
            }
         })
         .catch(() => {
            if (!cancelled) {
               setFetchState({ key, status: ERROR, definitions: [] })
            }
         })

      return () => {
         cancelled = true
      }
   }, [categoryKey, reloadKey])

   const currentKey = `${categoryKey}#${String(reloadKey)}`
   const isStale = fetchState.key !== currentKey
   const attrStatus = isStale ? LOADING : fetchState.status
   const definitions = isStale ? [] : fetchState.definitions
   const attributes = form.watch(ATTRIBUTES) ?? []
   /* The axes are read here only for the duplicate-name warning: an axis that
      repeats a spec attribute is a product whose buyer cannot tell «رنگ» the
      spec from «رنگ» the chooser. */
   const options = form.watch(OPTIONS) ?? []

   const patchDraft = (
      definitionId: string,
      patch: Partial<AttributeDraft>
   ) => {
      form.setValue(
         ATTRIBUTES,
         applyDraftPatch(attributes, definitionId, patch),
         { shouldDirty: true }
      )
   }

   const missingRequired = missingRequiredAttributeNames(
      definitions.map((definition) => ({
         id: definition.id,
         name: definition.name,
         isRequired: isDefinitionRequired(definition),
         isActive: true,
         /* The API sends `categories` on every row, and the rows display
            below read it unguarded anyway, so the fallback only keeps this
            tally total for a shape the component cannot otherwise render. */
         /* v8 ignore next */
         categories: definition.categories ?? [],
      })),
      categoryIds,
      new Set(attributes.map((draft) => draft.definitionId)),
      {
         globalIds: definitions
            .filter((definition) => definition.isGlobal === true)
            .map((definition) => definition.id),
      }
   )

   /* A spec attribute whose name is also an axis name: the buyer would face
      two «رنگ» controls that mean different things. Reported here because
      this is the step that holds the fetched definitions — the variants step
      only has ids. */
   const clashingAxisName = [
      ...new Set(
         options
            .map((axis: OptionAxisDraft) => axis.title.trim())
            .filter((title) => title.length > 0)
            .filter((title) =>
               definitions.some((definition) => definition.name === title)
            )
      ),
   ][0]

   /* «۳ از ۵» over the *required* attributes, because those are the ones that
      block publishing; counting all eight told the admin nothing about whether
      they could move on. */
   const progress = requiredProgress(definitions, attributes)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

   /**
    * Values left over from a category the admin moved away from.
    *
    * They used to vanish from the form but stay in `attributes[]`, so the next
    * save wrote a value for an attribute the product's own category says does
    * not apply — invisible here, visible on the storefront. Now they are named,
    * and the admin chooses whether to keep them.
    */
   const orphans = orphanDrafts(definitions, attributes)

   const keepOrphans = (keep: boolean) => {
      form.setValue(ATTRIBUTES, draftsToSubmit(definitions, attributes, keep), {
         shouldDirty: true,
      })
   }

   return (
      <div className="space-y-6">
         <div>
            <h2 className="text-lg font-bold">{t('specsTitle')}</h2>
            <p className="text-sm text-muted-foreground">{t('specsHint')}</p>
            {progress.total > 0 ? (
               <p
                  className="mt-1 text-xs text-muted-foreground tabular-nums"
                  /* `polite`, not `assertive`: the tally changes on every
                     keystroke in a required field, and interrupting the screen
                     reader each time would make the form unusable. */
                  aria-live="polite"
               >
                  {t('requiredProgress', {
                     filled: nf.format(progress.filled),
                     total: nf.format(progress.total),
                  })}
               </p>
            ) : null}
            {orphans.length > 0 ? (
               <div
                  role="status"
                  className="mt-2 rounded-lg border border-tone-warning/40 bg-tone-warning/10 p-2 text-xs text-tone-warning-text"
               >
                  <p>
                     {t('orphanDraftsNotice', {
                        count: nf.format(orphans.length),
                     })}
                  </p>
                  <label className="mt-1 flex items-center gap-1.5">
                     <ControlInput
                        type="checkbox"
                        defaultChecked
                        disabled={disabled}
                        onChange={(event) => {
                           keepOrphans(event.target.checked)
                        }}
                     />
                     {t('orphanDraftsKeep')}
                  </label>
               </div>
            ) : null}

            {clashingAxisName ? (
               <p role="alert" className="mt-2 text-sm text-tone-warning-text">
                  {t('variantsDuplicateWithSpec', { name: clashingAxisName })}
               </p>
            ) : null}
         </div>
         {/* ---------------- Attributes ---------------- */}
         <section className="space-y-3 rounded-xl border border-border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
               <h3 className="text-sm font-bold">{t('attributesTitle')}</h3>
               <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled || categoryKey === ''}
                  onClick={() => {
                     setDialogOpen(true)
                  }}
               >
                  <Plus className="h-4 w-4" />
                  {t('quickCreateAttribute')}
               </Button>
            </div>

            {categoryKey === '' ? (
               <div className="flex flex-col items-start gap-3 rounded-lg bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">
                     {t('noCategoryHint')}
                  </p>
                  {onSelectCategory ? (
                     <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={disabled}
                        onClick={onSelectCategory}
                     >
                        {t('goToCategoryStep')}
                     </Button>
                  ) : null}
               </div>
            ) : null}
            {categoryKey !== '' && attrStatus === LOADING ? (
               <p className="text-sm text-muted-foreground">
                  {t('attributesLoading')}
               </p>
            ) : null}
            {attrStatus === ERROR ? (
               <div className="flex items-center gap-2">
                  <p className="text-sm text-destructive">
                     {t('definitionsError')}
                  </p>
                  <Button
                     type="button"
                     variant="ghost"
                     size="sm"
                     onClick={() => {
                        setReloadKey((key) => key + 1)
                     }}
                  >
                     {commonT(RETRY)}
                  </Button>
               </div>
            ) : null}
            {attrStatus === READY ? (
               <SpecPresetsRow
                  definitions={definitions}
                  disabled={disabled}
                  onCreated={() => {
                     setReloadKey((key) => key + 1)
                  }}
               />
            ) : null}
            {attrStatus === READY && definitions.length === 0 ? (
               <div className="flex flex-col items-start gap-3 rounded-lg bg-muted/60 p-4">
                  <p className="text-sm text-muted-foreground">
                     {t('noDefinitionsHint')}
                  </p>
                  <Button
                     type="button"
                     size="sm"
                     disabled={disabled}
                     onClick={() => {
                        setDialogOpen(true)
                     }}
                  >
                     <Plus className="me-1.5 size-4" aria-hidden="true" />
                     {t('createFirstAttribute')}
                  </Button>
               </div>
            ) : null}

            {specSections(definitions, t('specsOtherGroup')).map(
               (section, _sectionIndex, allSections) => (
                  <div key={section.title} className="space-y-3">
                     {allSections.length > 1 ? (
                        <h4 className="pt-1 text-xs font-bold text-muted-foreground">
                           {section.title}
                        </h4>
                     ) : null}
                     {section.definitions.map((definition) => (
                        <SpecDefinitionRow
                           key={definition.id}
                           definition={definition}
                           draft={attributes.find(
                              (draft) => draft.definitionId === definition.id
                           )}
                           categoryIds={categoryIds}
                           disabled={disabled}
                           onPatch={(patch) => {
                              patchDraft(definition.id, patch)
                           }}
                        />
                     ))}
                  </div>
               )
            )}

            {missingRequired.length > 0 ? (
               <p role="alert" className="text-sm text-destructive">
                  {t('missingRequiredInline', {
                     names: missingRequired.join(runtimeT('joinLine371')),
                  })}
               </p>
            ) : null}
         </section>
         <AttributeCreateDialog
            open={dialogOpen}
            onClose={() => {
               setDialogOpen(false)
            }}
            categoryIds={categoryIds}
            onCreated={() => {
               setReloadKey((key) => key + 1)
            }}
         />
      </div>
   )
}
