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
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { toast } from 'react-hot-toast'

import type { ProductFormValues } from '../wizard-schema'
import { ProductFulfillmentFields } from './product-fulfillment-fields'
import { ProductSeoFields } from './product-seo-fields'
import { RequiredLabel } from './required-mark'

const API_ADMIN_BRANDS_QUICK_CREATE = '/api/admin/brands/quick-create' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const GENERIC_ERROR = 'genericError' as const
const BRAND_ID = 'brandId' as const
const LENGTH_APPROPRIATE = 'lengthAppropriate' as const
const LENGTH_NEEDS_DETAIL = 'lengthNeedsDetail' as const
const TITLE_MAX_LENGTH = 120
const TITLE_GOOD_LENGTH = 10
const DESCRIPTION_MAX_LENGTH = 5000
const DESCRIPTION_GOOD_LENGTH = 50

/* Distinct token background instead of a border/focus ring, matching the
   Select trigger beside these fields. */
const FIELD_CLASS =
   'border-transparent bg-muted shadow-none focus-visible:bg-accent focus-visible:ring-0 focus-visible:ring-offset-0'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

interface StepBasicProps {
   form: UseFormReturn<ProductFormValues>
   brands: Brand[]
   disabled: boolean
   /** Existing product id, for the slug URL preview; absent while creating. */
   productId?: string
   /** Lets the page refresh the brand list after a quick-create. */
   onBrandCreated?: () => void
}

export function StepBasic({
   form,
   brands,
   disabled,
   productId,
   onBrandCreated,
}: Readonly<StepBasicProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const [quickOpen, setQuickOpen] = useState(false)
   /* Brands created inline, before the route refresh brings them back as
      props. Without this the select's value pointed at an id with no
      matching item, so the field looked empty right after the success
      toast — and the «برند را انتخاب کنید» error stayed under it. */
   const [createdBrands, setCreatedBrands] = useState<
      { id: string; title: string }[]
   >([])
   const allBrands = [
      ...brands,
      ...createdBrands.filter(
         (created) => !brands.some((brand) => brand.id === created.id)
      ),
   ]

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
         const brand = (await response.json()) as {
            id: string
            title?: string
         }
         setCreatedBrands((previous) => [
            ...previous.filter((entry) => entry.id !== brand.id),
            { id: brand.id, title: brand.title ?? title },
         ])
         form.setValue(BRAND_ID, brand.id, {
            shouldDirty: true,
            shouldTouch: true,
            shouldValidate: true,
         })
         form.clearErrors(BRAND_ID)
         toast.success(t('brandCreatedToast'))
         onBrandCreated?.()
         return true
      } catch {
         toast.error(commonT(GENERIC_ERROR))
         return false
      }
   }

   return (
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
         <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
               <FormItem>
                  <RequiredLabel>{t('nameLabel')}</RequiredLabel>
                  <FormControl>
                     <Input
                        disabled={disabled}
                        placeholder={t('colTitle')}
                        maxLength={TITLE_MAX_LENGTH}
                        aria-required="true"
                        className={FIELD_CLASS}
                        {...field}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('titleGuide')}{' '}
                     <span className="tabular-nums">
                        {t('charCount', {
                           count: nf.format((field.value ?? '').length),
                           max: nf.format(TITLE_MAX_LENGTH),
                        })}
                     </span>
                     {' — '}
                     {t(
                        (field.value ?? '').trim().length >= TITLE_GOOD_LENGTH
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
                  <RequiredLabel>{t('brandLabel')}</RequiredLabel>
                  <Select
                     disabled={disabled}
                     onValueChange={(value) => {
                        field.onChange(value)
                        form.clearErrors(BRAND_ID)
                     }}
                     value={field.value}
                  >
                     <FormControl>
                        <SelectTrigger aria-required="true">
                           <SelectValue placeholder={t('selectBrand')} />
                        </SelectTrigger>
                     </FormControl>
                     <SelectContent>
                        {allBrands.map((brand) => (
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
                        maxLength={DESCRIPTION_MAX_LENGTH}
                        disabled={disabled}
                        placeholder={t('descriptionPlaceholder')}
                        variant="muted"
                        {...field}
                        value={field.value ?? ''}
                     />
                  </FormControl>
                  <FormDescription>
                     {t('descriptionGuide')}{' '}
                     <span className="tabular-nums">
                        {t('charCount', {
                           count: nf.format((field.value ?? '').length),
                           max: nf.format(DESCRIPTION_MAX_LENGTH),
                        })}
                     </span>
                     {' — '}
                     {t(
                        (field.value ?? '').trim().length >=
                           DESCRIPTION_GOOD_LENGTH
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
                        className={FIELD_CLASS}
                        {...field}
                     />
                  </FormControl>
                  <FormDescription>{t('keywordsHint')}</FormDescription>
                  <FormMessage />
               </FormItem>
            )}
         />
         <ProductSeoFields
            form={form}
            disabled={disabled}
            productId={productId}
         />
         <ProductFulfillmentFields form={form} disabled={disabled} />
      </div>
   )
}
