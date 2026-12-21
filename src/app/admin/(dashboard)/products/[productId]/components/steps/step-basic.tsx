'use client'

import { FETCH_CACHE_NO_STORE, MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { QuickCreateModal } from '@/components/admin/modals/quick-create-modal'
import { Button } from '@/components/admin/ui/button'
import {
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { Input } from '@/components/admin/ui/input'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { Brand } from '@/generated/prisma/client'
import { Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { toast } from 'react-hot-toast'

import type { ProductFormValues } from '../wizard-schema'
import { ProductFulfillmentFields } from './product-fulfillment-fields'

interface StepBasicProps {
   form: UseFormReturn<ProductFormValues>
   brands: Brand[]
   disabled: boolean
   /** Lets the page refresh the brand list after a quick-create. */
   onBrandCreated?: () => void
}

export function StepBasic({
   form,
   brands,
   disabled,
   onBrandCreated,
}: Readonly<StepBasicProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const [quickOpen, setQuickOpen] = useState(false)

   const createBrand = async (title: string): Promise<boolean> => {
      try {
         const response = await fetch('/api/admin/brands/quick-create', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title }),
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            toast.error(commonT('genericError'))
            return false
         }
         const brand = (await response.json()) as { id: string }
         form.setValue('brandId', brand.id, { shouldDirty: true })
         toast.success(t('brandCreatedToast'))
         onBrandCreated?.()
         return true
      } catch {
         toast.error(commonT('genericError'))
         return false
      }
   }

   return (
      <div className="grid gap-6 md:grid-cols-2">
         <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
               <FormItem>
                  <FormLabel>{t('nameLabel')}</FormLabel>
                  <FormControl>
                     <Input
                        disabled={disabled}
                        placeholder={t('colTitle')}
                        maxLength={120}
                        {...field}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('titleGuide')} {(field.value ?? '').length}/۱۲۰
                     {' — '}
                     {t(
                        (field.value ?? '').trim().length >= 10
                           ? 'lengthAppropriate'
                           : 'lengthNeedsDetail'
                     )}
                  </FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
         <FormField
            control={form.control}
            name="brandId"
            render={({ field }) => (
               <FormItem>
                  <FormLabel>{t('brandLabel')}</FormLabel>
                  <Select
                     disabled={disabled}
                     onValueChange={field.onChange}
                     value={field.value}
                  >
                     <FormControl>
                        <SelectTrigger>
                           <SelectValue placeholder={t('selectBrand')} />
                        </SelectTrigger>
                     </FormControl>
                     <SelectContent>
                        {brands.map((brand) => (
                           <SelectItem key={brand.id} value={brand.id}>
                              {brand.title}
                           </SelectItem>
                        ))}
                     </SelectContent>
                  </Select>
                  <FormDescription>{t('quickCreateBrandDesc')}</FormDescription>
                  <Button
                     type="button"
                     variant="outline"
                     size="sm"
                     className="justify-self-start"
                     disabled={disabled}
                     onClick={() => {
                        setQuickOpen(true)
                     }}
                  >
                     <Plus className="me-1.5 size-4" aria-hidden="true" />
                     {t('quickCreateBrand')}
                  </Button>
                  <FormMessage />
               </FormItem>
            )}
         />
         <QuickCreateModal
            title={t('brandQuickCreateTitle')}
            description={t('brandQuickCreateDesc')}
            fieldLabel={t('brandQuickCreateTitleLabel')}
            fieldPlaceholder={t('brandQuickCreateTitlePlaceholder')}
            submitLabel={t('brandQuickCreateSubmit')}
            minLength={2}
            isOpen={quickOpen}
            onClose={() => {
               setQuickOpen(false)
            }}
            onSubmit={createBrand}
         />
         <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
               <FormItem className="md:col-span-2">
                  <FormLabel>{t('descriptionLabel')}</FormLabel>
                  <FormControl>
                     <Textarea
                        rows={6}
                        maxLength={5000}
                        disabled={disabled}
                        placeholder={t('descriptionPlaceholder')}
                        {...field}
                        value={field.value ?? ''}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('descriptionGuide')} {(field.value ?? '').length}/۵۰۰۰
                     {' — '}
                     {t(
                        (field.value ?? '').trim().length >= 50
                           ? 'lengthAppropriate'
                           : 'lengthNeedsDetail'
                     )}
                  </FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
         <FormField
            control={form.control}
            name="keywords"
            render={({ field }) => (
               <FormItem className="md:col-span-2">
                  <FormLabel>{t('keywordsLabel')}</FormLabel>
                  <FormControl>
                     <Input
                        disabled={disabled}
                        placeholder={t('keywordsPlaceholder')}
                        {...field}
                     />
                  </FormControl>
                  <FormDescription>{t('keywordsHint')}</FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
         <ProductFulfillmentFields form={form} disabled={disabled} />
      </div>
   )
}
