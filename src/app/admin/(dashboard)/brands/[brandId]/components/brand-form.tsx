'use client'

import { FETCH_CACHE_NO_STORE, MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { AlertModal } from '@/components/admin/modals/alert-modal'
import { MediaField } from '@/components/admin/shared/media-field'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import {
   Form,
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { Input } from '@/components/admin/ui/input'
import { Separator } from '@/components/admin/ui/separator'
import { zodResolver } from '@hookform/resolvers/zod'
import { Trash } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useParams, useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const formSchema = z.object({
   /* `trim()` runs before `min(2)`, so a title of two spaces is rejected
      rather than saved and then rejected by the API. */
   title: z.string().trim().min(2),
   description: z.string().max(500).nullable().optional(),
   logo: z
      .union([z.url(), z.literal('')])
      .nullable()
      .optional(),
})

type BrandFormValues = z.infer<typeof formSchema>

interface BrandRecord {
   id: string
   title: string
   description: string | null
   logo: string | null
}

interface BrandFormProps {
   initialData: BrandRecord | null
}

export const BrandForm: React.FC<BrandFormProps> = ({ initialData }) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBrands)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const params = useParams()
   const router = useRouter()

   const [open, setOpen] = useState(false)
   const [loading, setLoading] = useState(false)

   const title = initialData ? t('editTitle') : t('createTitle')
   const description = initialData ? t('editDesc') : t('createDesc')
   const toastMessage = initialData ? t('updatedToast') : t('createdToast')
   const action = initialData ? commonT('saveChanges') : t('createTitle')

   const form = useForm<BrandFormValues>({
      resolver: zodResolver(formSchema),
      defaultValues: initialData || {
         title: '',
         description: '',
         logo: '',
      },
   })

   const onSubmit = async (data: BrandFormValues) => {
      try {
         setLoading(true)
         const response = await (initialData
            ? fetch(`/api/admin/brands/${String(params.brandId)}`, {
                 method: 'PATCH',
                 headers: { 'Content-Type': 'application/json' },
                 body: JSON.stringify(data),
                 cache: FETCH_CACHE_NO_STORE,
              })
            : fetch(`/api/admin/brands`, {
                 method: 'POST',
                 headers: { 'Content-Type': 'application/json' },
                 body: JSON.stringify(data),
                 cache: FETCH_CACHE_NO_STORE,
              }))
         if (!response.ok) throw new Error('Brand save failed')
         router.refresh()
         router.push(`/admin/brands`)
         toast.success(toastMessage)
      } catch {
         toast.error(commonT('genericError'))
      } finally {
         setLoading(false)
      }
   }

   const onDelete = async () => {
      try {
         setLoading(true)

         const response = await fetch(
            `/api/admin/brands/${String(params.brandId)}`,
            {
               method: 'DELETE',
               cache: FETCH_CACHE_NO_STORE,
            }
         )
         if (!response.ok) throw new Error('Brand delete failed')

         router.refresh()
         router.push(`/admin/brands`)
         toast.success(t('deletedToast'))
      } catch {
         toast.error(t('deleteBlockedToast'))
      } finally {
         setLoading(false)
         setOpen(false)
      }
   }

   return (
      <>
         <AlertModal
            isOpen={open}
            onClose={() => {
               setOpen(false)
            }}
            onConfirm={() => {
               void onDelete()
            }}
            loading={loading}
         />
         <div className="flex items-center justify-between">
            <AdminPageHeader title={title} description={description} />
            {initialData && (
               <Button
                  disabled={loading}
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                     setOpen(true)
                  }}
               >
                  <Trash className="h-4" />
               </Button>
            )}
         </div>
         <Separator />
         <Form {...form}>
            <form
               onSubmit={(event) => {
                  void form.handleSubmit(onSubmit)(event)
               }}
               className="space-y-8 w-full"
            >
               <div className="md:grid md:grid-cols-3 gap-8">
                  <FormField
                     control={form.control}
                     name="title"
                     render={({ field }) => (
                        <FormItem>
                           <FormLabel>{t('titleLabel')}</FormLabel>
                           <FormControl>
                              <Input
                                 disabled={loading}
                                 placeholder={t('colTitle')}
                                 {...field}
                              />
                           </FormControl>
                           <FormDescription>{t('titleHint')}</FormDescription>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name="description"
                     render={({ field }) => (
                        <FormItem>
                           <FormLabel>{t('descriptionLabel')}</FormLabel>
                           <FormControl>
                              <Input
                                 disabled={loading}
                                 placeholder={t('descriptionPlaceholder')}
                                 {...field}
                                 /* the schema allows null; the input does not */
                                 value={field.value ?? ''}
                              />
                           </FormControl>
                           <FormDescription>
                              {t('descriptionHint')}
                           </FormDescription>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
                  <FormField
                     control={form.control}
                     name="logo"
                     render={({ field }) => (
                        <FormItem>
                           <FormLabel>{t('logoLabel')}</FormLabel>
                           <FormControl>
                              <MediaField
                                 disabled={loading}
                                 value={field.value ? [field.value] : []}
                                 onChange={(url) => {
                                    field.onChange(url)
                                 }}
                                 onRemove={() => {
                                    field.onChange('')
                                 }}
                              />
                           </FormControl>
                           <FormDescription>{t('logoHint')}</FormDescription>
                           <FormMessage />
                        </FormItem>
                     )}
                  />
               </div>
               <Button disabled={loading} className="ml-auto" type="submit">
                  {action}
               </Button>
            </form>
         </Form>
      </>
   )
}
