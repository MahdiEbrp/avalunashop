'use client'

import type { OptionAxisDraft } from '@/lib/product-wizard'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   exceedsVariantCap,
   rebuildVariantRows,
   refreshVariantRowValues,
} from '@/lib/variants'
import { useTranslations } from 'next-intl'
import type { UseFormReturn } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'
import { structureKeyOf } from './lib/attribute-form-logic'
import { VariantAxes } from './variant-axes'
import { VariantMatrix, type VariantRowDraft } from './variant-matrix'

const CONTRACT_OPTIONS = 'options' as const
const CONTRACT_VARIANTS = 'variants' as const

interface StepVariantsProps {
   form: UseFormReturn<ProductFormValues>
   disabled: boolean
}

/**
 * «تنوع‌ها» — the axes and the SKU matrix they generate.
 *
 * Split out of the specs step, which used to hold both. The distinction the
 * step exists to teach is in the intro line: a spec attribute *describes* the
 * product, an axis *multiplies* it. Filling prices and then adding an axis
 * regenerates the matrix, so the matrix has to be on screen when the axes
 * change — which is only true when they are in the same step.
 */
export function StepVariants({ form, disabled }: Readonly<StepVariantsProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const axes = form.watch(CONTRACT_OPTIONS) ?? []
   const variants = form.watch(CONTRACT_VARIANTS) ?? []
   /* The draft stores definition *ids*, not names, so this step cannot tell
      whether an axis repeats a spec attribute. That check belongs to the specs
      step, which holds the fetched definitions; here the names are checked
      against each other only. */

   const setOptions = (next: OptionAxisDraft[]) => {
      const current = form.getValues(CONTRACT_VARIANTS) ?? []
      const previousOptions = form.getValues(CONTRACT_OPTIONS) ?? []
      form.setValue(CONTRACT_OPTIONS, next, { shouldDirty: true })

      /* Check the cap BEFORE materialising the matrix. `rebuildVariantRows`
         allocates one row per combination, so asking «did that exceed the
         cap?» afterwards means the browser has already built the thing the
         cap exists to prevent — a 3-axis product with 50 values each is
         125 000 rows, and the tab stops responding before any warning appears.
         `countCombinations` multiplies and stops at the cap, so it is safe to
         ask first. */
      if (exceedsVariantCap(next)) {
         /* Keep whatever rows exist; the message below explains why they were
            not regenerated, and the axes stay visible so the admin can undo. */
         return
      }

      /* Same per-axis value counts → the cells kept their order, so a purely
         textual edit can refresh values in place and keep every override. */
      const rows =
         structureKeyOf(next) === structureKeyOf(previousOptions)
            ? refreshVariantRowValues(next, current)
            : rebuildVariantRows(next, current)
      form.setValue(CONTRACT_VARIANTS, rows, { shouldDirty: true })
   }

   const patchVariant = (rowIndex: number, patch: Partial<VariantRowDraft>) => {
      form.setValue(
         CONTRACT_VARIANTS,
         variants.map((row, index) =>
            index === rowIndex ? { ...row, ...patch } : row
         ),
         { shouldDirty: true }
      )
   }

   const axisTitles = axes
      .map((axis: OptionAxisDraft) => axis.title.trim())
      .filter((title: string) => title.length > 0)
   const duplicateAxis = axisTitles.length !== new Set(axisTitles).size

   return (
      <div className="space-y-6">
         <div>
            <h2 className="text-lg font-bold">{t('variantsTitle')}</h2>
            <p className="text-sm text-muted-foreground">
               {t('variantsDescription')}
            </p>
            {/* The one sentence that separates the two steps. Without it, the
               admin adds an axis because «رنگ» felt like a spec, and ends up
               with two SKUs for a product that had one. */}
            <p className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
               {t('variantsIntro')}
            </p>
         </div>

         {duplicateAxis ? (
            <p role="alert" className="text-sm text-destructive">
               {t('variantsDuplicateAxis')}
            </p>
         ) : null}

         <section className="space-y-3 rounded-xl border border-border p-4">
            <h3 className="text-sm font-bold">{t('variantsTitle')}</h3>

            {axes.length === 0 ? (
               <p className="text-sm text-muted-foreground">
                  {t('variantsEmpty')}
               </p>
            ) : null}

            <VariantAxes
               axes={axes}
               disabled={disabled}
               onChange={setOptions}
            />

            <VariantMatrix
               rows={variants}
               axisCount={axes.length}
               capExceeded={exceedsVariantCap(axes)}
               disabled={disabled}
               onPatch={patchVariant}
            />
         </section>
      </div>
   )
}
