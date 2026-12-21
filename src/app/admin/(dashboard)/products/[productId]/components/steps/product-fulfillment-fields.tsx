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
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import type { UseFormReturn } from 'react-hook-form'

import type { ProductFormValues } from '../wizard-schema'

const CONTRACT_PREPARATIONDAYS = 'preparationDays' as const
const MAX_PREPARATION_DAYS = 365
const MAX_STOCK_QUANTITY = 1_000_000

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
                           min={name === CONTRACT_PREPARATIONDAYS ? 0 : 1}
                           max={
                              name === CONTRACT_PREPARATIONDAYS
                                 ? MAX_PREPARATION_DAYS
                                 : MAX_STOCK_QUANTITY
                           }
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
                     {name === CONTRACT_PREPARATIONDAYS ? (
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
