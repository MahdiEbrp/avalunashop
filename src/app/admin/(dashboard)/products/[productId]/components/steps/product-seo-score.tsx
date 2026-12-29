'use client'

import { Badge } from '@/components/admin/ui/badge'
import { productSlug } from '@/lib/product-url'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { type SeoGrade, scoreProductSeo } from '@/lib/seo-score'
import { cn } from '@/lib/utils'
import { AlertTriangleIcon, CheckIcon, OctagonAlertIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { type ProductFormValues, splitKeywords } from '../wizard-schema'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

const GRADE_TONE: Record<SeoGrade, 'success' | 'info' | 'warning' | 'danger'> =
   {
      excellent: 'success',
      good: 'info',
      'needs-work': 'warning',
      weak: 'danger',
   }

/** Attribute drafts that actually carry a value, as the audit counts rows. */
function filledAttributeCount(values: ProductFormValues): number {
   return (values.attributes ?? []).filter(
      (attribute) =>
         Boolean(attribute.text?.trim()) ||
         attribute.number !== undefined ||
         attribute.boolean !== undefined ||
         Boolean(attribute.date) ||
         (attribute.optionIds?.length ?? 0) > 0
   ).length
}

/**
 * Live SEO score for the product being edited, computed from the current
 * form state with the same pure engine the /admin/seo audit uses — so the
 * number here is the number the audit will show after saving. The slug
 * check reads the auto-generated segment when the box is empty, matching
 * what the save will store; variant stock sums into the offer check.
 */
export function ProductSeoScore({
   values,
}: Readonly<{ values: ProductFormValues }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminSeo)
   const variants = values.variants ?? []
   const scored = scoreProductSeo({
      title: values.title ?? '',
      seoTitle: values.seoTitle,
      seoDescription: values.seoDescription,
      slug: values.slug?.trim() || productSlug(values.title ?? ''),
      description: values.description,
      imageCount: values.images?.length ?? 0,
      keywordCount: splitKeywords(values.keywords).length,
      price: values.price ?? 0,
      stock:
         variants.length > 0
            ? variants.reduce((sum, variant) => sum + (variant.stock ?? 0), 0)
            : (values.stock ?? 0),
      categoryCount: values.categoryIds?.length ?? 0,
      hasBrand: Boolean(values.brandId),
      attributeCount: filledAttributeCount(values),
   })
   const issues = scored.checks.filter((check) => check.status !== 'pass')

   return (
      <section
         aria-labelledby="product-seo-score-heading"
         className="border-border bg-card flex flex-col gap-2 rounded-2xl border p-4"
      >
         <div className="flex items-center justify-between gap-2">
            <h2
               id="product-seo-score-heading"
               className="text-muted-foreground text-xs font-medium"
            >
               {t('liveScoreTitle')}
            </h2>
            <span className="flex items-center gap-2">
               <span className="text-lg font-extrabold tabular-nums">
                  {nf.format(scored.score)}
               </span>
               <Badge tone={GRADE_TONE[scored.grade]} dot={false}>
                  {scored.gradeLabel}
               </Badge>
            </span>
         </div>
         <p className="text-muted-foreground text-xs">{t('liveScoreHint')}</p>
         {issues.length === 0 ? (
            <p className="flex items-center gap-1.5 text-xs">
               <CheckIcon
                  className="text-tone-success size-3.5 shrink-0"
                  aria-hidden
               />
               {t('liveAllGood')}
            </p>
         ) : (
            <ul className="flex flex-col gap-1.5">
               {issues.map((issue) => (
                  <li
                     key={issue.id}
                     className="flex items-start gap-1.5 text-xs"
                  >
                     {issue.status === 'fail' ? (
                        <OctagonAlertIcon
                           className="text-destructive mt-0.5 size-3.5 shrink-0"
                           aria-hidden
                        />
                     ) : (
                        <AlertTriangleIcon
                           className="text-tone-warning mt-0.5 size-3.5 shrink-0"
                           aria-hidden
                        />
                     )}
                     <span
                        className={cn(issue.status === 'fail' && 'font-medium')}
                     >
                        {issue.label}
                        <span className="text-muted-foreground block">
                           {issue.hint}
                        </span>
                     </span>
                  </li>
               ))}
            </ul>
         )}
      </section>
   )
}
