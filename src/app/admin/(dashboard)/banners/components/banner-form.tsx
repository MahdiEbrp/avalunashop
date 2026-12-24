'use client'

import { AlertModal } from '@/components/admin/modals/alert-modal'
import { Button } from '@/components/admin/ui/button'
import {
   Dialog,
   DialogContent,
   DialogDescription,
   DialogHeader,
   DialogTitle,
} from '@/components/admin/ui/dialog'
import { Form } from '@/components/admin/ui/form'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import type { BannerWithIncludes } from '@/types/prisma'
import { zodResolver } from '@hookform/resolvers/zod'
import { Trash } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { type Resolver, useForm } from 'react-hook-form'
import { toast } from 'react-hot-toast'

import type { BannerCategoryOption } from './banner-form-fields'
import { BannerFormFields } from './banner-form-fields'
import { type BannerFormValues, bannerFormSchema } from './banner-form-schema'

const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const API_ADMIN_BANNERS = '/api/admin/banners' as const
const HTTP_POST_METHOD = 'POST' as const
const ADMIN_BANNERS = '/admin/banners' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const SAVE_CHANGES = 'saveChanges' as const
const SAVING = 'saving' as const
const DELETE_2 = 'delete' as const
const CANCEL = 'cancel' as const

interface BannerFormProps {
   // Prisma's generated type is absent until postinstall in this workspace.
   // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents -- null is a meaningful create-form state
   initialData: BannerWithIncludes | null
   categories?: BannerCategoryOption[]
   /** When true, renders inline (page) instead of inside the dialog. */
   inline?: boolean
   /** Dialog mode: controls visibility. Ignored when `inline`. */
   open?: boolean
   onOpenChange?: (open: boolean) => void
   onSaved?: () => void
   onDeleted?: () => void
}

export const BannerForm: React.FC<BannerFormProps> = ({
   initialData,
   categories = [],
   inline = true,
   open,
   onOpenChange,
   onSaved,
   onDeleted,
}) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBanners)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()

   const [confirmDelete, setConfirmDelete] = useState(false)
   const [loading, setLoading] = useState(false)

   const isDialog = !inline
   const dialogOpen = isDialog ? (open ?? false) : true
   const closeDialog = () => {
      onOpenChange?.(false)
   }

   const title = initialData ? t('editTitle') : t('createTitle')
   const description = initialData ? t('editDesc') : t('createDesc')
   const toastMessage = initialData ? t('updatedToast') : t('createdToast')

   const form = useForm<BannerFormValues>({
      resolver: zodResolver(
         bannerFormSchema
      ) as unknown as Resolver<BannerFormValues>,
      defaultValues: {
         label: initialData?.label ?? '',
         image: initialData?.image ?? '',
         mobileImage: initialData?.mobileImage ?? null,
         linkUrl: initialData?.linkUrl ?? null,
         isActive: initialData?.isActive ?? true,
         sortOrder: initialData?.sortOrder ?? 0,
         categoryIds: (initialData?.categories ?? []).map(
            (category) => category.id
         ),
      },
   })
   useUnsavedChangesGuard(form.formState.isDirty && !loading && dialogOpen)

   /* Re-seed the dialog form each time it opens for a different banner. */
   useEffect(() => {
      if (!dialogOpen) return
      form.reset({
         label: initialData?.label ?? '',
         image: initialData?.image ?? '',
         mobileImage: initialData?.mobileImage ?? null,
         linkUrl: initialData?.linkUrl ?? null,
         isActive: initialData?.isActive ?? true,
         sortOrder: initialData?.sortOrder ?? 0,
         categoryIds: (initialData?.categories ?? []).map(
            (category) => category.id
         ),
      })
      /* eslint-disable-next-line react-hooks/exhaustive-deps -- form.reset keeps a stable identity; re-seed only when the open target changes */
   }, [dialogOpen, initialData])

   const submit = async (data: BannerFormValues) => {
      try {
         setLoading(true)
         const payload = {
            label: data.label.trim(),
            image: data.image,
            mobileImage: data.mobileImage || null,
            linkUrl: data.linkUrl?.trim() ? data.linkUrl.trim() : null,
            isActive: data.isActive,
            sortOrder: data.sortOrder,
            categoryIds: data.categoryIds,
         }
         const formatApiAdminBannersInitialDataId = () => {
            const formatted =
               `/api/admin/banners/${initialData?.id ?? ''}` as const
            return formatted
         }
         const response = await (initialData
            ? fetch(formatApiAdminBannersInitialDataId(), {
                 method: HTTP_PATCH_METHOD,
                 headers: { 'content-type': JSON_CONTENT_TYPE },
                 body: JSON.stringify(payload),
                 cache: FETCH_CACHE_NO_STORE,
              })
            : fetch(API_ADMIN_BANNERS, {
                 method: HTTP_POST_METHOD,
                 headers: { 'content-type': JSON_CONTENT_TYPE },
                 body: JSON.stringify(payload),
                 cache: FETCH_CACHE_NO_STORE,
              }))
         if (!response.ok) {
            const formatBannerSaveFailedWithResponseStatus = () => {
               const formatted =
                  `Banner save failed with ${response.status}` as const
               return formatted
            }
            throw new Error(formatBannerSaveFailedWithResponseStatus())
         }
         toast.success(toastMessage)
         onSaved?.()
         if (isDialog) {
            closeDialog()
            return
         }
         router.refresh()
         router.push(ADMIN_BANNERS)
      } catch {
         toast.error(t('saveFailedToast'))
      } finally {
         setLoading(false)
      }
   }

   const onDelete = async () => {
      /* v8 ignore next -- the delete control only renders for existing banners; the guard is defensive */
      if (!initialData) return
      try {
         setLoading(true)
         const formatApiAdminBannersInitialDataId =
            `/api/admin/banners/${initialData?.id ?? ''}` as const
         const response = await fetch(formatApiAdminBannersInitialDataId, {
            method: HTTP_DELETE_METHOD,
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            const formatBannerDeleteFailedWithResponseStatus = () => {
               const formatted =
                  `Banner delete failed with ${response.status}` as const
               return formatted
            }
            throw new Error(formatBannerDeleteFailedWithResponseStatus())
         }
         toast.success(t('deletedToast'))
         onDeleted?.()
         if (isDialog) {
            closeDialog()
            return
         }
         router.refresh()
         router.push(ADMIN_BANNERS)
      } catch {
         toast.error(t('deleteFailedToast'))
      } finally {
         setLoading(false)
         setConfirmDelete(false)
      }
   }

   let submitLabel = t('createTitle')
   if (initialData) submitLabel = commonT(SAVE_CHANGES)
   if (loading) submitLabel = commonT(SAVING)

   const body = (
      <>
         <AlertModal
            isOpen={confirmDelete}
            onClose={() => {
               setConfirmDelete(false)
            }}
            onConfirm={() => {
               void onDelete()
            }}
            loading={loading}
         />
         <div className="flex items-center justify-between gap-2">
            {isDialog ? null : (
               <div>
                  <h2 className="text-base font-bold">{title}</h2>
                  <p className="text-xs text-muted-foreground">{description}</p>
               </div>
            )}
            {initialData ? (
               <Button
                  disabled={loading}
                  variant="destructive"
                  size="sm"
                  aria-label={commonT(DELETE_2)}
                  onClick={() => {
                     setConfirmDelete(true)
                  }}
               >
                  <Trash className="h-4 w-4" />
               </Button>
            ) : null}
         </div>
         <Form {...form}>
            <form
               onSubmit={(event) => {
                  event.preventDefault()
                  void form.handleSubmit(submit)(event)
               }}
               className="space-y-6"
            >
               <BannerFormFields
                  form={form}
                  categories={categories}
                  disabled={loading}
               />
               <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
                  {isDialog ? (
                     <Button
                        type="button"
                        variant="ghost"
                        disabled={loading}
                        onClick={closeDialog}
                     >
                        {commonT(CANCEL)}
                     </Button>
                  ) : null}
                  <Button disabled={loading} type="submit">
                     {submitLabel}
                  </Button>
               </div>
            </form>
         </Form>
      </>
   )

   if (!isDialog) {
      return <div className="space-y-4">{body}</div>
   }

   return (
      <Dialog
         open={dialogOpen}
         onOpenChange={(openState) => {
            onOpenChange?.(openState)
         }}
      >
         <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
            <DialogHeader>
               <DialogTitle>{title}</DialogTitle>
               <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {body}
         </DialogContent>
      </Dialog>
   )
}
