'use client'

import { AlertModal } from '@/components/admin/modals/alert-modal'
import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { MediaField } from '@/components/admin/shared/media-field'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SeoMetaFields } from '@/components/admin/shared/seo-meta-fields'
import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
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
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import type { Category } from '@/generated/prisma/client'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import type { CategoryNode } from '@/lib/category-tree'
import { mediaUrlSchema } from '@/lib/media-url'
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
import { type Resolver, useForm, useWatch } from 'react-hook-form'
import { toast } from 'react-hot-toast'
import * as z from 'zod'

const PAIR_COUNT = 2
const PERCENT_SCALE = 100
const HTTP_INTERNAL_ERROR_STATUS = 500
const LIMIT_100000 = 100_000
const SAVE_CHANGES = 'saveChanges' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const API_ADMIN_CATEGORIES = `/api/admin/categories` as const
const HTTP_POST_METHOD = 'POST' as const
const CATEGORY_CYCLE_2 = 'CATEGORY_CYCLE' as const
const CATEGORY_SAVE_FAILED = 'Category save failed' as const
const ADMIN_CATEGORIES = '/admin/categories' as const
const GENERIC_ERROR = 'genericError' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const CATEGORY_DELETE_FAILED = 'Category delete failed' as const
const DELETE_2 = 'delete' as const
const DASH_SEPARATOR = '— ' as const

const NO_PARENT = '__root__'

const categoriesT = createTranslator({
   locale: 'fa',
   messages,
   namespace: 'adminCategories',
})

const formSchema = z.object({
   title: z
      .string()
      .trim()
      .min(PAIR_COUNT, categoriesT('titleRequired'))
      .max(PERCENT_SCALE, categoriesT('titleRequired')),
   description: z
      .string()
      .max(HTTP_INTERNAL_ERROR_STATUS)
      .nullable()
      .optional(),
   image: mediaUrlSchema.nullable().optional(),
   seoTitle: z.string().trim().max(MAX_SEO_TITLE_LENGTH).nullable().optional(),
   seoDescription: z
      .string()
      .trim()
      .max(MAX_SEO_DESCRIPTION_LENGTH)
      .nullable()
      .optional(),
   parentId: z.string().nullable().optional(),
   sortOrder: z.coerce.number().int().min(0).max(LIMIT_100000).default(0),
   isActive: z.boolean().default(true),
})

type CategoryFormValues = z.infer<typeof formSchema>

interface CategoryFormProps {
   // `null` is the create-form state; retain it explicitly for generated Prisma types.
   initialData: Category | null
   /** Full tree; used to offer valid parents and hide the subtree being edited. */
   tree?: CategoryNode[]
}

function flattenTree(
   nodes: CategoryNode[],
   depth = 0
): { node: CategoryNode; depth: number }[] {
   return nodes.flatMap((node) => [
      { node, depth },
      ...flattenTree(node.children, depth + 1),
   ])
}

function collectSubtree(nodes: CategoryNode[], id: string): Set<string> {
   const walk = (list: CategoryNode[]): CategoryNode | undefined => {
      for (const item of list) {
         if (item.id === id) return item
         const found = walk(item.children)
         if (found) return found
      }
      return undefined
   }
   const root = walk(nodes)
   const ids = new Set<string>()
   const collect = (node: CategoryNode | undefined) => {
      if (!node) return
      ids.add(node.id)
      for (const child of node.children) collect(child)
   }
   collect(root)
   return ids
}

function ReviewRow({
   label,
   value,
}: Readonly<{ label: string; value: string }>) {
   return (
      <div className="min-w-0">
         <dt className="text-xs text-muted-foreground">{label}</dt>
         <dd className="truncate text-sm font-medium">{value}</dd>
      </div>
   )
}

export const CategoryForm: React.FC<CategoryFormProps> = ({
   initialData,
   tree = [],
}) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminCategories)
   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const params = useParams()
   const router = useRouter()

   const [open, setOpen] = useState(false)
   const [loading, setLoading] = useState(false)

   const title = initialData ? t('editTitle') : t('createTitle')
   const description = initialData ? t('editDesc') : t('createDesc')
   const toastMessage = initialData ? t('updatedToast') : t('createdToast')
   const action = initialData ? commonT(SAVE_CHANGES) : t('createTitle')

   const form = useForm<CategoryFormValues>({
      resolver: zodResolver(
         formSchema
      ) as unknown as Resolver<CategoryFormValues>,
      defaultValues: initialData
         ? {
              title: initialData.title,
              description: initialData.description,
              image: initialData.image ?? null,
              seoTitle: initialData.seoTitle ?? '',
              seoDescription: initialData.seoDescription ?? '',
              parentId: initialData.parentId ?? null,
              sortOrder: initialData.sortOrder,
              isActive: initialData.isActive,
           }
         : {
              title: '',
              description: '',
              image: null,
              seoTitle: '',
              seoDescription: '',
              parentId: null,
              sortOrder: 0,
              isActive: true,
           },
   })
   useUnsavedChangesGuard(
      form.formState.isDirty && !loading,
      commonT('unsavedChanges')
   )

   const blocked = initialData
      ? collectSubtree(tree, initialData.id)
      : new Set<string>()
   const parentOptions = flattenTree(tree).filter(
      ({ node }) => !blocked.has(node.id)
   )
   const watched = useWatch({ control: form.control })
   const parentTitle =
      parentOptions.find(({ node }) => node.id === watched.parentId)?.node
         .title ?? t('parentRoot')

   const onSubmit = async (data: CategoryFormValues) => {
      try {
         setLoading(true)
         const payload = {
            ...data,
            parentId: data.parentId ?? null,
         }
         const formatApiAdminCategoriesStringParamsCategoryId = () => {
            const formatted =
               `/api/admin/categories/${String(params.categoryId)}` as const
            return formatted
         }
         const response = await (initialData
            ? fetch(formatApiAdminCategoriesStringParamsCategoryId(), {
                 method: HTTP_PATCH_METHOD,
                 headers: { 'Content-Type': JSON_CONTENT_TYPE },
                 body: JSON.stringify(payload),
                 cache: FETCH_CACHE_NO_STORE,
              })
            : fetch(API_ADMIN_CATEGORIES, {
                 method: HTTP_POST_METHOD,
                 headers: { 'Content-Type': JSON_CONTENT_TYPE },
                 body: JSON.stringify(payload),
                 cache: FETCH_CACHE_NO_STORE,
              }))
         if (!response.ok) {
            const result = (await response.json().catch(() => null)) as {
               message?: string
            } | null
            if (result?.message === CATEGORY_CYCLE_2) {
               toast.error(t('cycleToast'))
               return
            }
            throw new Error(CATEGORY_SAVE_FAILED)
         }
         router.refresh()
         router.push(ADMIN_CATEGORIES)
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

         const formatApiAdminCategoriesStringParamsCategoryId =
            `/api/admin/categories/${String(params.categoryId)}` as const
         const response = await fetch(
            formatApiAdminCategoriesStringParamsCategoryId,
            {
               method: HTTP_DELETE_METHOD,
               cache: FETCH_CACHE_NO_STORE,
            }
         )
         if (!response.ok) throw new Error(CATEGORY_DELETE_FAILED)

         router.refresh()
         router.push(ADMIN_CATEGORIES)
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
         <AdminPageHeader
            title={title}
            description={description}
            backHref="/admin/categories"
            backLabel={t('backToList')}
            actions={
               initialData ? (
                  <Button
                     disabled={loading}
                     variant="destructive"
                     size="sm"
                     aria-label={commonT(DELETE_2)}
                     onClick={() => {
                        setOpen(true)
                     }}
                  >
                     <Trash className="h-4 w-4" />
                  </Button>
               ) : undefined
            }
         />
         <Form {...form}>
            <form
               onSubmit={(event) => {
                  void form.handleSubmit(onSubmit)(event)
               }}
               className="w-full max-w-3xl"
            >
               <AdminWizard
                  editMode={Boolean(initialData)}
                  loading={loading}
                  submitLabel={action}
                  steps={[
                     {
                        id: 'basic',
                        label: wizardT('basicInfo'),
                        validate: () =>
                           form.trigger(['title', 'parentId', 'description']),
                        hasError: Boolean(
                           form.formState.errors.title ??
                           form.formState.errors.description
                        ),
                        content: (
                           <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                              <FormField
                                 control={form.control}
                                 name="title"
                                 render={({ field }) => (
                                    <FormItem>
                                       <FormLabel>
                                          {t('nameLabel')}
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
                                             placeholder={t('nameLabel')}
                                             {...field}
                                          />
                                       </FormControl>
                                       <FormMessage />
                                    </FormItem>
                                 )}
                              />
                              <FormField
                                 control={form.control}
                                 name="parentId"
                                 render={({ field }) => (
                                    <FormItem>
                                       <FormLabel>{t('parentLabel')}</FormLabel>
                                       <Select
                                          disabled={loading}
                                          value={field.value ?? NO_PARENT}
                                          onValueChange={(value) => {
                                             field.onChange(
                                                value === NO_PARENT
                                                   ? null
                                                   : value
                                             )
                                          }}
                                       >
                                          <FormControl>
                                             <SelectTrigger>
                                                <SelectValue
                                                   placeholder={t('parentRoot')}
                                                />
                                             </SelectTrigger>
                                          </FormControl>
                                          <SelectContent>
                                             <SelectItem value={NO_PARENT}>
                                                {t('parentRoot')}
                                             </SelectItem>
                                             {parentOptions.map(
                                                ({ node, depth }) => (
                                                   <SelectItem
                                                      key={node.id}
                                                      value={node.id}
                                                   >
                                                      {`${DASH_SEPARATOR.repeat(depth)}${node.title}`}
                                                   </SelectItem>
                                                )
                                             )}
                                          </SelectContent>
                                       </Select>
                                       <FormDescription>
                                          {t('parentDesc')}
                                       </FormDescription>
                                       <FormMessage />
                                    </FormItem>
                                 )}
                              />
                              <FormField
                                 control={form.control}
                                 name="description"
                                 render={({ field }) => (
                                    <FormItem className="md:col-span-2">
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
                                             value={field.value ?? ''}
                                          />
                                       </FormControl>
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
                        id: 'display',
                        label: wizardT('display'),
                        validate: () =>
                           form.trigger(['image', 'sortOrder', 'isActive']),
                        hasError: Boolean(
                           form.formState.errors.image ??
                           form.formState.errors.sortOrder
                        ),
                        content: (
                           <div className="grid grid-cols-1 gap-6">
                              <FormField
                                 control={form.control}
                                 name="image"
                                 render={({ field }) => (
                                    <FormItem>
                                       <FormLabel>{t('imageLabel')}</FormLabel>
                                       <MediaField
                                          disabled={loading}
                                          value={
                                             field.value ? [field.value] : []
                                          }
                                          onChange={(value) => {
                                             field.onChange(value)
                                          }}
                                          onRemove={() => {
                                             field.onChange(null)
                                          }}
                                       />
                                       <FormDescription>
                                          {t('imageDesc')}
                                       </FormDescription>
                                       <FormMessage />
                                    </FormItem>
                                 )}
                              />
                              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                 <FormField
                                    control={form.control}
                                    name="sortOrder"
                                    render={({ field }) => (
                                       <FormItem>
                                          <FormLabel>
                                             {t('sortOrderLabel')}
                                          </FormLabel>
                                          <FormControl>
                                             <Input
                                                type="number"
                                                disabled={loading}
                                                {...field}
                                             />
                                          </FormControl>
                                          <FormDescription>
                                             {t('sortOrderDesc')}
                                          </FormDescription>
                                          <FormMessage />
                                       </FormItem>
                                    )}
                                 />
                                 <FormField
                                    control={form.control}
                                    name="isActive"
                                    render={({ field }) => (
                                       <FormItem className="flex flex-row items-start gap-3 rounded-md border p-4">
                                          <FormControl>
                                             <Checkbox
                                                checked={field.value}
                                                onCheckedChange={field.onChange}
                                             />
                                          </FormControl>
                                          <div className="space-y-1 leading-none">
                                             <FormLabel>
                                                {t('activeLabel')}
                                             </FormLabel>
                                             <FormDescription>
                                                {t('activeDesc')}
                                             </FormDescription>
                                          </div>
                                       </FormItem>
                                    )}
                                 />
                              </div>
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
                              <dl className="grid grid-cols-1 gap-4 rounded-2xl bg-muted/50 p-4 sm:grid-cols-2">
                                 <ReviewRow
                                    label={t('nameLabel')}
                                    value={watched.title ?? ''}
                                 />
                                 <ReviewRow
                                    label={t('parentLabel')}
                                    value={parentTitle}
                                 />
                                 <ReviewRow
                                    label={t('descriptionLabel')}
                                    value={watched.description ?? ''}
                                 />
                                 <ReviewRow
                                    label={t('sortOrderLabel')}
                                    value={String(watched.sortOrder ?? 0)}
                                 />
                                 <ReviewRow
                                    label={t('activeLabel')}
                                    value={
                                       watched.isActive
                                          ? t('statusActive')
                                          : t('statusInactive')
                                    }
                                 />
                                 <ReviewRow
                                    label={t('imageLabel')}
                                    value={watched.image ?? '—'}
                                 />
                              </dl>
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
