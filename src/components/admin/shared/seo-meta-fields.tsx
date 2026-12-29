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
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import type { Control, FieldValues } from 'react-hook-form'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/**
 * SEO title/description overrides for category and brand forms — the same
 * fields, caps and counters the product wizard shows, so «توضیحات سئو»
 * means one thing everywhere in the panel. Empty means «fall back to the
 * page title/description»; the API stores that as NULL.
 */
export function SeoMetaFields<TValues extends FieldValues>({
   control,
   disabled,
}: Readonly<{
   control: Control<TValues>
   disabled?: boolean
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminSeo)
   return (
      <>
         <FormField
            control={control}
            name={'seoTitle' as never}
            render={({ field }) => (
               <FormItem className="md:col-span-2">
                  <FormLabel>{t('metaTitleLabel')}</FormLabel>
                  <FormControl>
                     <Input
                        disabled={disabled}
                        maxLength={MAX_SEO_TITLE_LENGTH}
                        placeholder={t('metaTitlePlaceholder')}
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={field.value ?? ''}
                        onChange={field.onChange}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('metaTitleHint')}{' '}
                     {t('counter', {
                        count: nf.format(
                           ((field.value as string | null) ?? '').length
                        ),
                        max: nf.format(MAX_SEO_TITLE_LENGTH),
                     })}
                  </FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
         <FormField
            control={control}
            name={'seoDescription' as never}
            render={({ field }) => (
               <FormItem className="md:col-span-2">
                  <FormLabel>{t('metaDescriptionLabel')}</FormLabel>
                  <FormControl>
                     <Textarea
                        rows={3}
                        disabled={disabled}
                        maxLength={MAX_SEO_DESCRIPTION_LENGTH}
                        placeholder={t('metaDescriptionPlaceholder')}
                        name={field.name}
                        ref={field.ref}
                        onBlur={field.onBlur}
                        value={field.value ?? ''}
                        onChange={field.onChange}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('metaDescriptionHint')}{' '}
                     {t('counter', {
                        count: nf.format(
                           ((field.value as string | null) ?? '').length
                        ),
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
