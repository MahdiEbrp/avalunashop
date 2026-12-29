'use client'

import { AlertModal } from '@/components/admin/modals/alert-modal'
import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { MediaField } from '@/components/admin/shared/media-field'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SeoMetaFields } from '@/components/admin/shared/seo-meta-fields'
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
import { BrandMark } from '@/components/brand-mark'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import {
   MAX_SEO_DESCRIPTION_LENGTH,
   MAX_SEO_TITLE_LENGTH,
} from '@/lib/product-seo'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import messages from '@/message/fa.json'
import { zodResolver } from '@hookform/resolvers/zod'
import { Trash } from 'lucide-react'
import { createTranslator, useTranslations } from 'next-intl'
import { useParams, useRouter } from 'next/navigation'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const PAIR_COUNT = 2
const HTTP_INTERNAL_ERROR_STATUS = 500
const SAVE_CHANGES = 'saveChanges' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const API_ADMIN_BRANDS = `/api/admin/brands` as const
const HTTP_POST_METHOD = 'POST' as const
const BRAND_SAVE_FAILED = 'Brand save failed' as const
const ADMIN_BRANDS = `/admin/brands` as const
const GENERIC_ERROR = 'genericError' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const BRAND_DELETE_FAILED = 'Brand delete failed' as const

const brandsT = createTranslator({
   locale: 'fa',
   messages,
   namespace: 'adminBrands',
})

const formSchema = z.object({
   /* `trim()` runs before `min(2)`, so a title of two spaces is rejected
      rather than saved and then rejected by the API. */
   title: z.string().trim().min(PAIR_COUNT, brandsT('titleRequired')),
   description: z
      .string()
      .max(HTTP_INTERNAL_ERROR_STATUS, brandsT('descriptionTooLong'))
      .nullable()
      .optional(),
   logo: z
      .union([z.url(), z.literal('')])
      .nullable()
      .optional(),
   seoTitle: z.string().trim().max(MAX_SEO_TITLE_LENGTH).nullable().optional(),
   seoDescription: z
      .string()
      .trim()
      .max(MAX_SEO_DESCRIPTION_LENGTH)
      .nullable()
      .optional(),
})

type BrandFormValues = z.infer<typeof formSchema>

interface BrandRecord {
   id: string
   title: string
   description: string | null
   logo: string | null
   seoTitle: string | null
   seoDescription: string | null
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
   const action = initialData ? commonT(SAVE_CHANGES) : t('createTitle')

   const form = useForm<BrandFormValues>({
      resolver: zodResolver(formSchema),
      defaultValues: initialData || {
         title: '',
         description: '',
         logo: '',
         seoTitle: '',
         seoDescription: '',
      },
   })

   const watched = useWatch({ control: form.control })

   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   useUnsavedChangesGuard(
      form.formState.isDirty && !loading,
      commonT('unsavedChanges')
   )

   const onSubmit = async (data: BrandFormValues) => {
      try {
         setLoading(true)
         const formatApiAdminBrandsStringParamsBrandId = () => {
            const formatted =
               `/api/admin/brands/${String(params.brandId)}` as const
            return formatted
         }
         const response = await (initialData
            ? fetch(formatApiAdminBrandsStringParamsBrandId(), {
                 method: HTTP_PATCH_METHOD,
                 headers: { 'Content-Type': JSON_CONTENT_TYPE },
                 body: JSON.stringify(data),
                 cache: FETCH_CACHE_NO_STORE,
              })
            : fetch(API_ADMIN_BRANDS, {
                 method: HTTP_POST_METHOD,
                 headers: { 'Content-Type': JSON_CONTENT_TYPE },
                 body: JSON.stringify(data),
                 cache: FETCH_CACHE_NO_STORE,
              }))
         if (!response.ok) throw new Error(BRAND_SAVE_FAILED)
         router.refresh()
         router.push(ADMIN_BRANDS)
         toast.success(toastMessage)
      } catch {
         toast.error(commonT(GENERIC_ERROR))
      } finally {
         setLoading(false)
      }
   }

   const onDelete = async () => {
      try {
         setLoading(true)

         const formatApiAdminBrandsStringParamsBrandId =
            `/api/admin/brands/${String(params.brandId)}` as const
         const response = await fetch(formatApiAdminBrandsStringParamsBrandId, {
            method: HTTP_DELETE_METHOD,
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error(BRAND_DELETE_FAILED)

         router.refresh()
         router.push(ADMIN_BRANDS)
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
               <AdminWizard
                  editMode={Boolean(initialData)}
                  loading={loading}
                  submitLabel={action}
                  steps={[
                     {
                        id: 'basic',
                        label: wizardT('basicInfo'),
                        validate: () => form.trigger(['title', 'description']),
                        hasError: Boolean(form.formState.errors.title),
                        content: (
                           <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                              <FormField
                                 control={form.control}
                                 name="title"
                                 render={({ field }) => (
                                    <FormItem>
                                       <FormLabel>
                                          {t('titleLabel')}
                                          <span
                                             aria-hidden="true"
                                             className="text-destructive"
                                          >
                                             {' *'}
                                          </span>
                                       </FormLabel>
                                       <FormControl>
                                          <Input
                                             disabled={loading}
                                             aria-required="true"
                                             placeholder={t('colTitle')}
                                             {...field}
                                          />
                                       </FormControl>
                                       <FormDescription>
                                          {t('titleHint')}
                                       </FormDescription>
                                       <FormMessage />
                                    </FormItem>
                                 )}
                              />
                              <FormField
                                 control={form.control}
                                 name="description"
                                 render={({ field }) => (
                                    <FormItem>
                                       <FormLabel>
                                          {t('descriptionLabel')}
                                       </FormLabel>
                                       <FormControl>
                                          <Input
                                             disabled={loading}
                                             placeholder={t(
                                                'descriptionPlaceholder'
                                             )}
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
                              <SeoMetaFields
                                 control={form.control}
                                 disabled={loading}
                              />
                           </div>
                        ),
                     },
                     {
                        id: 'media',
                        label: wizardT('media'),
                        content: (
                           <div className="mx-auto grid w-full max-w-md gap-4">
                              <FormField
                                 control={form.control}
                                 name="logo"
                                 render={({ field }) => (
                                    <FormItem>
                                       <FormLabel>{t('logoLabel')}</FormLabel>
                                       <FormControl>
                                          <MediaField
                                             layout="stacked"
                                             previewAspect="square"
                                             previewFit="contain"
                                             hideHint
                                             disabled={loading}
                                             value={
                                                field.value ? [field.value] : []
                                             }
                                             onChange={(url) => {
                                                field.onChange(url)
                                             }}
                                             onRemove={() => {
                                                field.onChange('')
                                             }}
                                          />
                                       </FormControl>
                                       <FormDescription>
                                          {t('logoHint')}
                                       </FormDescription>
                                       <FormMessage />
                                    </FormItem>
                                 )}
                              />
                           </div>
                        ),
                     },
                     {
                        id: 'review',
                        label: wizardT('review'),
                        content: (
                           <div className="grid grid-cols-1 gap-4">
                              <p className="text-sm text-muted-foreground">
                                 {wizardT('checkBeforeSave')}
                              </p>
                              <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-4">
                                 <BrandMark
                                    title={watched.title || t('colTitle')}
                                    logo={watched.logo || null}
                                    className="size-14 rounded-2xl"
                                 />
                                 <div className="min-w-0">
                                    <p className="truncate font-bold">
                                       {watched.title}
                                    </p>
                                    <p className="truncate text-sm text-muted-foreground">
                                       {watched.description ||
                                          wizardT('notSet')}
                                    </p>
                                 </div>
                              </div>
                              <dl className="grid grid-cols-1 gap-4 rounded-2xl bg-muted/50 p-4 text-sm sm:grid-cols-2">
                                 <div className="min-w-0">
                                    <dt className="text-xs text-muted-foreground">
                                       {t('reviewSlug')}
                                    </dt>
                                    <dd
                                       dir="ltr"
                                       className="truncate text-end font-medium"
                                    >
                                       {`/products?brand=${encodeURIComponent(watched.title ?? '')}`}
                                    </dd>
                                 </div>
                                 <div>
                                    <dt className="text-xs text-muted-foreground">
                                       {t('reviewStatus')}
                                    </dt>
                                    <dd className="font-medium">
                                       {t('reviewStatusLive')}
                                    </dd>
                                 </div>
                                 <div>
                                    <dt className="text-xs text-muted-foreground">
                                       {t('descriptionLabel')}
                                    </dt>
                                    <dd className="font-medium">
                                       {watched.description ||
                                          wizardT('notSet')}
                                    </dd>
                                 </div>
                                 <div>
                                    <dt className="text-xs text-muted-foreground">
                                       {t('reviewLogo')}
                                    </dt>
                                    <dd className="font-medium">
                                       {watched.logo
                                          ? t('reviewLogoSet')
                                          : t('reviewLogoMissing')}
                                    </dd>
                                 </div>
                              </dl>
                              <div className="flex flex-wrap items-end gap-6 rounded-2xl bg-muted/50 p-4">
                                 <figure className="grid justify-items-center gap-2">
                                    <BrandMark
                                       title={watched.title || t('colTitle')}
                                       logo={watched.logo || null}
                                       className="size-5 rounded-md"
                                    />
                                    <figcaption className="text-xs text-muted-foreground">
                                       {t('previewCardSize')}
                                    </figcaption>
                                 </figure>
                                 <figure className="grid justify-items-center gap-2">
                                    <span className="flex h-14 w-24 items-center justify-center rounded-2xl bg-white px-2 py-1.5 ring-1 ring-border">
                                       <BrandMark
                                          title={watched.title || t('colTitle')}
                                          logo={watched.logo || null}
                                          className="h-full w-full rounded-none shadow-none ring-0"
                                       />
                                    </span>
                                    <figcaption className="text-xs text-muted-foreground">
                                       {t('previewStripSize')}
                                    </figcaption>
                                 </figure>
                                 <figure className="grid justify-items-center gap-2">
                                    <BrandMark
                                       title={watched.title || t('colTitle')}
                                       logo={watched.logo || null}
                                       className="size-14 rounded-2xl"
                                    />
                                    <figcaption className="text-xs text-muted-foreground">
                                       {t('previewAdminSize')}
                                    </figcaption>
                                 </figure>
                              </div>
                           </div>
                        ),
                     },
                  ]}
               />
            </form>
         </Form>
      </>
   )
}
