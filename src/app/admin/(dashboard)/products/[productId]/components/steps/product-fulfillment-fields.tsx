'use client'

import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import {
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { Input } from '@/components/admin/ui/input'
import { useTranslations } from 'next-intl'
import type { UseFormReturn } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'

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
                        <Input
                           type="number"
                           step={1}
                           min={name === 'preparationDays' ? 0 : 1}
                           max={name === 'preparationDays' ? 365 : 1_000_000}
                           disabled={disabled}
                           name={field.name}
                           ref={field.ref}
                           onBlur={field.onBlur}
                           value={field.value ?? ''}
                           onChange={(event) => {
                              field.onChange(
                                 event.target.value === ''
                                    ? null
                                    : event.target.valueAsNumber
                              )
                           }}
                        />
                     </FormControl>
                     {name === 'preparationDays' ? (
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
