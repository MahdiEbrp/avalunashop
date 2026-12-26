'use client'

import { QuickCreateModal } from '@/components/admin/modals/quick-create-modal'
import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import {
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormMessage,
} from '@/components/admin/ui/form'
import type { Category } from '@/generated/prisma/client'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'
import { toast } from 'react-hot-toast'

import type { ProductFormValues } from '../wizard-schema'
import { RequiredLabel } from './required-mark'

const API_ADMIN_CATEGORIES_QUICK_CREATE_PATH =
   '/api/admin/categories/quick-create' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const CONTRACT_GENERICERROR = 'genericError' as const
const CONTRACT_CATEGORYIDS = 'categoryIds' as const

interface StepOrganizationProps {
   form: UseFormReturn<ProductFormValues>
   categories: Category[]
   disabled: boolean
   /** Lets the page refresh the category list after a quick-create. */
   onCategoryCreated?: () => void
}

export function StepOrganization({
   form,
   categories,
   disabled,
   onCategoryCreated,
}: Readonly<StepOrganizationProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const [quickOpen, setQuickOpen] = useState(false)
   /* Same inline-create gap as the brand select: until the route refresh
      lands, a just-created category has no row to show its checked state. */
   const [createdCategories, setCreatedCategories] = useState<
      { id: string; title: string }[]
   >([])
   const allCategories = [
      ...categories,
      ...createdCategories.filter(
         (created) => !categories.some((category) => category.id === created.id)
      ),
   ]

   const createCategory = async (title: string): Promise<boolean> => {
      try {
         const response = await fetch(API_ADMIN_CATEGORIES_QUICK_CREATE_PATH, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ title }),
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            toast.error(commonT(CONTRACT_GENERICERROR))
            return false
         }
         const category = (await response.json()) as {
            id: string
            title?: string
         }
         setCreatedCategories((previous) => [
            ...previous.filter((entry) => entry.id !== category.id),
            { id: category.id, title: category.title ?? title },
         ])
         const current = form.getValues(CONTRACT_CATEGORYIDS)
         form.setValue(
            CONTRACT_CATEGORYIDS,
            [...new Set([...current, category.id])],
            { shouldDirty: true, shouldTouch: true, shouldValidate: true }
         )
         form.clearErrors(CONTRACT_CATEGORYIDS)
         toast.success(t('categoryCreatedToast'))
         onCategoryCreated?.()
         return true
      } catch {
         toast.error(commonT(CONTRACT_GENERICERROR))
         return false
      }
   }

   return (
      <div className="space-y-3">
         <div className="flex justify-end">
            <Button
               type="button"
               variant="ghost"
               size="sm"
               disabled={disabled}
               onClick={() => {
                  setQuickOpen(true)
               }}
            >
               {t('quickCreateCategory')}
            </Button>
         </div>
         <QuickCreateModal
            title={t('quickCreateCategory')}
            description={t('quickCreateCategoryDesc')}
            isOpen={quickOpen}
            onClose={() => {
               setQuickOpen(false)
            }}
            onSubmit={createCategory}
         />
         <FormField
            control={form.control}
            name="categoryIds"
            render={({ field }) => (
               <FormItem>
                  <RequiredLabel>{t('categorySelectLabel')}</RequiredLabel>
                  <FormDescription>{t('selectCategory')}</FormDescription>
                  <FormControl>
                     <fieldset
                        disabled={disabled}
                        className="grid max-h-96 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-border p-3 sm:grid-cols-2 lg:grid-cols-3"
                     >
                        {allCategories.map((category) => {
                           const checked = field.value.includes(category.id)
                           return (
                              <label
                                 key={category.id}
                                 className="flex cursor-pointer items-center gap-2 rounded-md border border-transparent px-2 py-1.5 transition hover:border-border hover:bg-secondary"
                              >
                                 <Checkbox
                                    /* The wrapping `<label>` names the control
                                    for a sighted user, but a Radix checkbox is
                                    a `button` with `role="checkbox"`, not an
                                    input a label can point at — so assistive
                                    tech (and `getByRole('checkbox', {name})`)
                                    needs the name stated outright. */
                                    aria-label={category.title}
                                    checked={checked}
                                    onCheckedChange={(next) => {
                                       field.onChange(
                                          next === true
                                             ? [...field.value, category.id]
                                             : field.value.filter(
                                                  (id) => id !== category.id
                                               )
                                       )
                                       if (next === true)
                                          form.clearErrors(CONTRACT_CATEGORYIDS)
                                    }}
                                 />
                                 <span className="text-sm">
                                    {category.title}
                                 </span>
                              </label>
                           )
                        })}
                     </fieldset>
                  </FormControl>
                  <FormMessage />
               </FormItem>
            )}
         />
      </div>
   )
}
