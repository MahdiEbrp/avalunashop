'use client'

import {
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import type { UseFormReturn } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'
import { PersianNumberInput } from './persian-number-input'

const PREPARATION_DAYS = 'preparationDays' as const

const fields = [
   ['weightGrams', 'weightLabel'],
   ['packagedWeightGrams', 'packagedWeightLabel'],
   ['preparationDays', 'preparationLabel'],
] as const

export function ProductFulfillmentFields({
   form,
   disabled,
}: Readonly<{ form: UseFormReturn<ProductFormValues>; disabled: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   return (
      <>
         {fields.map(([name, label]) => (
            <FormField
               key={name}
               control={form.control}
               name={name}
               render={({ field }) => (
                  <FormItem>
                     <FormLabel>{t(label)}</FormLabel>
                     <FormControl>
                        {/* Persian digits with separators while typing, like
                           the price boxes; an empty box stays `null`, which
                           is how «not recorded» differs from zero. A zero
                           preparation time is a real answer («آماده ارسال»),
                           so only that field prints its zero. */}
                        <PersianNumberInput
                           disabled={disabled}
                           name={field.name}
                           ref={field.ref}
                           onBlur={field.onBlur}
                           value={field.value}
                           showZero={name === PREPARATION_DAYS}
                           onValueChange={(value) => {
                              field.onChange(value ?? null)
                           }}
                        />
                     </FormControl>
                     {name === PREPARATION_DAYS ? (
                        <FormDescription>
                           {t('preparationHint')}
                        </FormDescription>
                     ) : null}
                     <FormMessage />
                  </FormItem>
               )}
            />
         ))}
      </>
   )
}
