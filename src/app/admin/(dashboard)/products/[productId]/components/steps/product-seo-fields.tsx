'use client'

import {
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { Input } from '@/components/admin/ui/input'
import { Textarea } from '@/components/ui/textarea'
import {
   MAX_SEO_DESCRIPTION_LENGTH,
   MAX_SEO_TITLE_LENGTH,
} from '@/lib/product-seo'
import {
   MAX_PRODUCT_SLUG_LENGTH,
   normalizeProductSlugInput,
   productPath,
   productSlug,
   trimTrailingHyphens,
} from '@/lib/product-url'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { type UseFormReturn, useWatch } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'

const TITLE_FIELD = 'title' as const
const SLUG_FIELD = 'slug' as const
const SEO_TITLE_FIELD = 'seoTitle' as const
const SEO_DESCRIPTION_FIELD = 'seoDescription' as const
const LTR = 'ltr' as const
/* The id segment only exists after the first save; the preview keeps the
   shape honest instead of inventing an id. */
const PENDING_ID = '…' as const
const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * Slug + SEO overrides, in the basic step next to the title/description they
 * override. The slug box is empty-means-auto: its placeholder and the URL
 * preview both show the segment the title would generate, and typing
 * replaces it (normalised as typed, re-validated by the API, which answers
 * a taken slug with a named 409 the form turns into a Persian toast).
 */
export function ProductSeoFields({
   form,
   disabled,
   productId,
}: Readonly<{
   form: UseFormReturn<ProductFormValues>
   disabled: boolean
   productId?: string
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const title = useWatch({ control: form.control, name: TITLE_FIELD }) ?? ''
   const autoSlug = title.trim() ? productSlug(title) : ''

   return (
      <>
         <FormField
            control={form.control}
            name={SLUG_FIELD}
            render={({ field }) => {
               const typed = trimTrailingHyphens(field.value ?? '')
               /* Decoded for display: the admin reads the Persian segment,
                  not its percent-encoding. */
               const preview = decodeURIComponent(
                  productPath(productId ?? PENDING_ID, title, typed || null)
               )
               return (
                  <FormItem className="md:col-span-2">
                     <FormLabel>{t('slugLabel')}</FormLabel>
                     <FormControl>
                        <Input
                           disabled={disabled}
                           dir={LTR}
                           maxLength={MAX_PRODUCT_SLUG_LENGTH}
                           placeholder={autoSlug}
                           name={field.name}
                           ref={field.ref}
                           onBlur={field.onBlur}
                           value={field.value ?? ''}
                           onChange={(event) => {
                              field.onChange(
                                 normalizeProductSlugInput(event.target.value)
                              )
                           }}
                        />
                     </FormControl>
                     <FormDescription>{t('slugHint')}</FormDescription>
                     <FormDescription dir={LTR} className="break-all">
                        {t('slugPreview', { path: preview })}
                     </FormDescription>
                     <FormMessage />
                  </FormItem>
               )
            }}
         />
         <FormField
            control={form.control}
            name={SEO_TITLE_FIELD}
            render={({ field }) => (
               <FormItem className="md:col-span-2">
                  <FormLabel>{t('seoTitleLabel')}</FormLabel>
                  <FormControl>
                     <Input
                        disabled={disabled}
                        maxLength={MAX_SEO_TITLE_LENGTH}
                        placeholder={t('seoTitlePlaceholder')}
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={field.value ?? ''}
                        onChange={field.onChange}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('seoTitleHint')}{' '}
                     {t('seoCounter', {
                        count: nf.format((field.value ?? '').length),
                        max: nf.format(MAX_SEO_TITLE_LENGTH),
                     })}
                  </FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
         <FormField
            control={form.control}
            name={SEO_DESCRIPTION_FIELD}
            render={({ field }) => (
               <FormItem className="md:col-span-2">
                  <FormLabel>{t('seoDescriptionLabel')}</FormLabel>
                  <FormControl>
                     <Textarea
                        rows={3}
                        disabled={disabled}
                        maxLength={MAX_SEO_DESCRIPTION_LENGTH}
                        placeholder={t('seoDescriptionPlaceholder')}
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={field.value ?? ''}
                        onChange={field.onChange}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('seoDescriptionHint')}{' '}
                     {t('seoCounter', {
                        count: nf.format((field.value ?? '').length),
                        max: nf.format(MAX_SEO_DESCRIPTION_LENGTH),
                     })}
                  </FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
      </>
   )
}
