'use client'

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
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { Plus } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { toast } from 'react-hot-toast'

import type { ProductFormValues } from '../wizard-schema'
import { ProductFulfillmentFields } from './product-fulfillment-fields'

const API_ADMIN_BRANDS_QUICK_CREATE = '/api/admin/brands/quick-create' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const GENERIC_ERROR = 'genericError' as const
const BRAND_ID = 'brandId' as const
const VALUE_ = ' — ' as const
const FIELD_VALUE_TRIM_LENGTH_10 = 10
const LENGTH_APPROPRIATE = 'lengthAppropriate' as const
const LENGTH_NEEDS_DETAIL = 'lengthNeedsDetail' as const
const FIELD_VALUE_TRIM_LENGTH_50 = 50

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_products_productId_components_steps_step_basic' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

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
         const response = await fetch(API_ADMIN_BRANDS_QUICK_CREATE, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ title }),
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            toast.error(commonT(GENERIC_ERROR))
            return false
         }
         const brand = (await response.json()) as { id: string }
         form.setValue(BRAND_ID, brand.id, { shouldDirty: true })
         toast.success(t('brandCreatedToast'))
         onBrandCreated?.()
         return true
      } catch {
         toast.error(commonT(GENERIC_ERROR))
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
                     {t('titleGuide')} {(field.value ?? '').length}
                     {runtimeT('textLine91')}
                     {VALUE_}
                     {t(
                        (field.value ?? '').trim().length >=
                           FIELD_VALUE_TRIM_LENGTH_10
                           ? LENGTH_APPROPRIATE
                           : LENGTH_NEEDS_DETAIL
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
                     {t('descriptionGuide')} {(field.value ?? '').length}
                     {runtimeT('textLine175')}
                     {VALUE_}
                     {t(
                        (field.value ?? '').trim().length >=
                           FIELD_VALUE_TRIM_LENGTH_50
                           ? LENGTH_APPROPRIATE
                           : LENGTH_NEEDS_DETAIL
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
