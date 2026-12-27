'use client'

/* Enter-to-advance is a keyboard shortcut on the fields inside the
   wizard form, not an interactive element of its own. */
/* eslint-disable jsx-a11y/no-noninteractive-element-interactions -- Enter shortcut for inner fields */

import { AlertModal } from '@/components/admin/modals/alert-modal'
import { WizardStepper } from '@/components/admin/shared/wizard-stepper'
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
import { isBannerPlacement } from '@/lib/banners'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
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
import {
   BannerStepContent,
   BannerStepDisplay,
   BannerStepImages,
   BannerStepReview,
} from './banner-form-fields'
import {
   type BannerFormValues,
   bannerFormSchema,
   bannerStepFields,
   bannerWizardSteps,
} from './banner-form-schema'

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

const STEP_LABEL_KEYS = {
   content: 'stepContent',
   images: 'stepImages',
   display: 'stepDisplay',
   review: 'stepReview',
} as const

interface BannerFormProps {
   // Prisma's generated type is absent until postinstall in this workspace.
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

const dayOf = (value: Date | string | null | undefined) =>
   value ? new Date(value).toISOString().slice(0, 10) : null

function defaults(initialData: BannerWithIncludes | null): BannerFormValues {
   return {
      label: initialData?.label ?? '',
      subtitle: initialData?.subtitle ?? null,
      ctaLabel: initialData?.ctaLabel ?? null,
      altText: initialData?.altText ?? null,
      image: initialData?.image ?? '',
      mobileImage: initialData?.mobileImage ?? null,
      linkUrl: initialData?.linkUrl ?? null,
      placement: isBannerPlacement(initialData?.placement)
         ? initialData.placement
         : 'HERO',
      startsAt: dayOf(initialData?.startsAt),
      endsAt: dayOf(initialData?.endsAt),
      isActive: initialData?.isActive ?? true,
      sortOrder: initialData?.sortOrder ?? 0,
      categoryIds: (initialData?.categories ?? []).map(
         (category) => category.id
      ),
   }
}

function buildPayload(data: BannerFormValues) {
   return {
      label: data.label.trim(),
      subtitle: data.subtitle?.trim() || null,
      ctaLabel: data.ctaLabel?.trim() || null,
      altText: data.altText?.trim() || null,
      image: data.image,
      mobileImage: data.mobileImage || null,
      linkUrl: data.linkUrl?.trim() ? data.linkUrl.trim() : null,
      placement: data.placement,
      /* The picker holds Gregorian days; the stored window is inclusive,
         so the end day expands to its last instant. */
      startsAt: data.startsAt ? `${data.startsAt}T00:00:00.000Z` : null,
      endsAt: data.endsAt ? `${data.endsAt}T23:59:59.999Z` : null,
      isActive: data.isActive,
      sortOrder: data.sortOrder,
      categoryIds: data.categoryIds,
   }
}

function StepBody({
   step,
   form,
   categories,
   loading,
}: Readonly<{
   step: (typeof bannerWizardSteps)[number]
   form: ReturnType<typeof useForm<BannerFormValues>>
   categories: BannerCategoryOption[]
   loading: boolean
}>) {
   switch (step) {
      case 'images': {
         return <BannerStepImages form={form} disabled={loading} />
      }
      case 'display': {
         return (
            <BannerStepDisplay
               form={form}
               categories={categories}
               disabled={loading}
            />
         )
      }
      case 'review': {
         return <BannerStepReview form={form} />
      }
      default: {
         return <BannerStepContent form={form} disabled={loading} />
      }
   }
}

/**
 * Banner editor as a wizard, like the product form: content → images →
 * display & scheduling → preview & publish. Editing starts with every step
 * reachable (fixing one field should not mean walking the whole wizard);
 * creating gates forward jumps on the current step validating, and saving
 * validates everything and jumps to the first failing step.
 */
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
   const [stepIndex, setStepIndex] = useState(0)
   const [furthest, setFurthest] = useState(
      initialData ? bannerWizardSteps.length - 1 : 0
   )

   const isDialog = !inline
   const dialogOpen = isDialog ? (open ?? false) : true
   const closeDialog = () => {
      onOpenChange?.(false)
   }

   const title = initialData ? t('editTitle') : t('createTitle')
   const description = initialData ? t('editDesc') : t('createDesc')
   const toastMessage = initialData ? t('updatedToast') : t('createdToast')
   const step = bannerWizardSteps[stepIndex]
   const isLastStep = step === 'review'

   const form = useForm<BannerFormValues>({
      resolver: zodResolver(
         bannerFormSchema
      ) as unknown as Resolver<BannerFormValues>,
      defaultValues: defaults(initialData),
   })
   useUnsavedChangesGuard(form.formState.isDirty && !loading && dialogOpen)

   /* Re-seed the dialog form each time it opens for a different banner. */
   useEffect(() => {
      if (!dialogOpen) return
      form.reset(defaults(initialData))
      /* eslint-disable-next-line react-hooks/set-state-in-effect -- re-seeding the wizard when the dialog opens for another banner */
      setStepIndex(0)
      setFurthest(initialData ? bannerWizardSteps.length - 1 : 0)
      /* eslint-disable-next-line react-hooks/exhaustive-deps -- form.reset keeps a stable identity; re-seed only when the open target changes */
   }, [dialogOpen, initialData])

   const gotoStep = (index: number) => {
      const next = Math.min(Math.max(index, 0), bannerWizardSteps.length - 1)
      setStepIndex((previous) =>
         next > previous ? Math.min(next, furthest) : next
      )
   }

   const handleNext = async () => {
      const valid = await form.trigger([...bannerStepFields[step]])
      if (!valid) return
      const next = Math.min(stepIndex + 1, bannerWizardSteps.length - 1)
      setFurthest((previous) => Math.max(previous, next))
      setStepIndex(next)
   }

   const submit = async (data: BannerFormValues) => {
      try {
         setLoading(true)
         const payload = buildPayload(data)
         const response = await (initialData
            ? fetch(`/api/admin/banners/${initialData.id}`, {
                 method: 'PATCH',
                 headers: { 'content-type': 'application/json' },
                 body: JSON.stringify(payload),
                 cache: FETCH_CACHE_NO_STORE,
              })
            : fetch('/api/admin/banners', {
                 method: 'POST',
                 headers: { 'content-type': 'application/json' },
                 body: JSON.stringify(payload),
                 cache: FETCH_CACHE_NO_STORE,
              }))
         if (!response.ok) {
            throw new Error(`Banner save failed with ${response.status}`)
         }
         toast.success(toastMessage)
         onSaved?.()
         if (isDialog) {
            closeDialog()
            return
         }
         router.refresh()
         router.push('/admin/banners')
      } catch {
         toast.error(t('saveFailedToast'))
      } finally {
         setLoading(false)
      }
   }

   const submitAll = () => {
      void form.handleSubmit(submit, (errors) => {
         const index = bannerWizardSteps
            .slice(0, -1)
            .findIndex((name) =>
               bannerStepFields[name].some((field) => field in errors)
            )
         if (index !== -1) {
            setFurthest((current) => Math.max(current, index))
            setStepIndex(index)
         }
      })()
   }

   const onDelete = async () => {
      if (!initialData) return
      try {
         setLoading(true)
         const response = await fetch(`/api/admin/banners/${initialData.id}`, {
            method: 'DELETE',
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            throw new Error(`Banner delete failed with ${response.status}`)
         }
         toast.success(t('deletedToast'))
         onDeleted?.()
         if (isDialog) {
            closeDialog()
            return
         }
         router.refresh()
         router.push('/admin/banners')
      } catch {
         toast.error(t('deleteFailedToast'))
      } finally {
         setLoading(false)
         setConfirmDelete(false)
      }
   }

   const stepErrors = Object.fromEntries(
      bannerWizardSteps.map((name) => [
         name,
         bannerStepFields[name].some((field) => field in form.formState.errors),
      ])
   )

   let submitLabel = t('publishBanner')
   if (initialData) submitLabel = commonT('saveChanges')
   if (loading) submitLabel = commonT('saving')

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
         <div className="flex min-w-0 items-center justify-between gap-2">
            {isDialog ? null : (
               <div className="min-w-0">
                  <h2 className="text-base font-bold">{title}</h2>
                  <p className="text-xs text-muted-foreground">{description}</p>
               </div>
            )}
            {initialData ? (
               <Button
                  disabled={loading}
                  variant="destructive"
                  size="sm"
                  aria-label={commonT('delete')}
                  onClick={() => {
                     setConfirmDelete(true)
                  }}
               >
                  <Trash className="h-4 w-4" />
               </Button>
            ) : null}
         </div>
         <WizardStepper
            steps={bannerWizardSteps.map((name) => ({
               id: name,
               label: t(STEP_LABEL_KEYS[name]),
            }))}
            current={stepIndex}
            errors={stepErrors}
            onSelect={gotoStep}
            reachable={(index) => index <= furthest}
            label={t('wizardStepsLabel')}
         />
         <p className="text-xs text-muted-foreground">
            {t('stepOf', {
               current: nf.format(stepIndex + 1),
               total: nf.format(bannerWizardSteps.length),
            })}
         </p>
         <Form {...form}>
            <form
               onSubmit={(event) => {
                  event.preventDefault()
                  if (isLastStep) submitAll()
                  else void handleNext()
               }}
               onKeyDown={(event) => {
                  /* Enter advances early steps, never submits: only the
                     final save button does. */
                  const target = event.target as HTMLElement
                  if (
                     event.key === 'Enter' &&
                     target.tagName === 'INPUT' &&
                     (target as HTMLInputElement).type !== 'checkbox' &&
                     (target as HTMLInputElement).type !== 'radio'
                  ) {
                     event.preventDefault()
                     if (!isLastStep) void handleNext()
                  }
               }}
               className="min-w-0 space-y-6"
            >
               <StepBody
                  step={step}
                  form={form}
                  categories={categories}
                  loading={loading}
               />
               <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
                  <div className="flex flex-wrap gap-2">
                     {stepIndex > 0 ? (
                        <Button
                           type="button"
                           variant="ghost"
                           disabled={loading}
                           onClick={() => {
                              gotoStep(stepIndex - 1)
                           }}
                        >
                           {t('previousStep')}
                        </Button>
                     ) : null}
                     {isDialog ? (
                        <Button
                           type="button"
                           variant="ghost"
                           disabled={loading}
                           onClick={closeDialog}
                        >
                           {commonT('cancel')}
                        </Button>
                     ) : null}
                  </div>
                  {isLastStep ? (
                     <Button key="wizard-submit" disabled={loading} type="submit">
                        {submitLabel}
                     </Button>
                  ) : (
                     /* type=button + distinct key: a submit-typed «ادامه»
                        (or one morphing into submit in the same DOM node)
                        auto-saves past the review step. */
                     <Button
                        key="wizard-continue"
                        disabled={loading}
                        type="button"
                        onClick={(event) => {
                           event.preventDefault()
                           void handleNext()
                        }}
                     >
                        {t('nextStep', {
                           step: t(
                              STEP_LABEL_KEYS[bannerWizardSteps[stepIndex + 1]]
                           ),
                        })}
                     </Button>
                  )}
               </div>
            </form>
         </Form>
      </>
   )

   if (!isDialog) {
      return <div className="min-w-0 space-y-4">{body}</div>
   }

   return (
      <Dialog
         open={dialogOpen}
         onOpenChange={(openState) => {
            onOpenChange?.(openState)
         }}
      >
         <DialogContent className="max-h-[92vh] w-full max-w-4xl overflow-y-auto">
            <DialogHeader>
               <DialogTitle>{title}</DialogTitle>
               <DialogDescription>{description}</DialogDescription>
            </DialogHeader>
            {body}
         </DialogContent>
      </Dialog>
   )
}
/* eslint-enable jsx-a11y/no-noninteractive-element-interactions -- Enter shortcut for inner fields */
