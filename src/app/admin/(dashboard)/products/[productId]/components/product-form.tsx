'use client'

/* Enter-to-advance is a keyboard shortcut on the fields inside the
   wizard form, not an interactive element of its own. */
/* eslint-disable jsx-a11y/no-noninteractive-element-interactions -- Enter shortcut for inner fields */
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { ProductPreviewCard } from '@/components/admin/shared/product-preview-card'
import { ReadinessChecklist } from '@/components/admin/shared/readiness-checklist'
import { WizardStepper } from '@/components/admin/shared/wizard-stepper'
import { Button } from '@/components/admin/ui/button'
import { Form } from '@/components/admin/ui/form'
import type { Brand, Category } from '@/generated/prisma/client'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import { productPath } from '@/lib/product-url'
import {
   attributeDraftsFromRows,
   optionAxesFromOptions,
   toApiAttributeValues,
   toApiOptions,
   toApiVariants,
   variantRowsFromVariants,
} from '@/lib/product-wizard'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import type { ProductWizardData } from '@/types/prisma'
import { zodResolver } from '@hookform/resolvers/zod'
import { EllipsisVerticalIcon, Trash2Icon } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useParams, useRouter } from 'next/navigation'
import * as React from 'react'
import {
   type FieldErrors,
   type Resolver,
   useForm,
   useWatch,
} from 'react-hook-form'
import { toast } from 'react-hot-toast'

import { ProductSeoScore } from './steps/product-seo-score'
import { StepBasic } from './steps/step-basic'
import { StepMedia } from './steps/step-media'
import { StepOrganization } from './steps/step-organization'
import { StepPricing } from './steps/step-pricing'
import { StepReview } from './steps/step-review'
import { StepSpecs } from './steps/step-specs'
import { StepVariants } from './steps/step-variants'
import {
   type ProductFormValues,
   type WizardStep,
   formSchema,
   splitKeywords,
   stepFields,
   wizardSteps,
} from './wizard-schema'

const PUBLISHED_2 = 'PUBLISHED' as const
const DRAFT_2 = 'DRAFT' as const
const MEDIA = 'media' as const
const PRICING = 'pricing' as const
const ORGANIZATION = 'organization' as const
const SPECS = 'specs' as const
const VARIANTS = 'variants' as const
const REVIEW = 'review' as const
const VALUE_ = ', ' as const
const ESCAPE = 'Escape' as const
const MOUSEDOWN = 'mousedown' as const
const KEYDOWN = 'keydown' as const
const API_ADMIN_PRODUCTS = '/api/admin/products' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const IF_RESPONSE_STATUS_422 = 422
const PRODUCT_SLUG_TAKEN = 'PRODUCT_SLUG_TAKEN' as const
const INVALID_PRODUCT_SLUG = 'INVALID_PRODUCT_SLUG' as const
const BASIC = 'basic' as const
const PRODUCT_SAVE_FAILED = 'Product save failed' as const
const ADMIN_PRODUCTS = '/admin/products' as const
const GENERIC_ERROR = 'genericError' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const PRODUCT_DELETE_FAILED = 'Product delete failed' as const
const SAVING = 'saving' as const
const SAVE_CHANGES = 'saveChanges' as const
const CLOSE = 'close' as const
const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_products_productId_components_product_form' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The Persian toast for a slug rejection, or null for any other failure.
 * A taken/invalid slug is fixable in the basic step, so the caller also
 * jumps back there.
 */
function slugErrorToastKey(
   message: string | undefined
): 'slugTaken' | 'slugInvalid' | null {
   if (message === PRODUCT_SLUG_TAKEN) return 'slugTaken'
   if (message === INVALID_PRODUCT_SLUG) return 'slugInvalid'
   return null
}

/**
 * A save failure the admin can fix in a named step (slug conflict → basic,
 * missing required attributes → specs), or null for a generic failure.
 */
function productSaveError(
   body: { message?: string; missing?: string[] },
   status: number
): {
   step: WizardStep
   toastKey: 'slugTaken' | 'slugInvalid' | 'missingRequiredToast'
   names?: string[]
} | null {
   const slugToastKey = slugErrorToastKey(body.message)
   if (slugToastKey) return { step: BASIC, toastKey: slugToastKey }
   const names = body.missing ?? []
   if (status === IF_RESPONSE_STATUS_422 && names.length > 0) {
      return { step: SPECS, toastKey: 'missingRequiredToast', names }
   }
   return null
}

export function buildPayload(values: ProductFormValues, isAvailable: boolean) {
   /* The wizard is the single editor of the catalog relations: options and
      variants always travel (an empty list wipes them on PATCH — exactly
      what removing every axis in the UI means), and attribute values are
      replaced wholesale. `status` makes the draft/publish buttons real:
      POST defaults to PUBLISHED server-side, so it must always be explicit. */
   return {
      title: values.title.trim(),
      description: values.description ?? null,
      /* Empty slug is the "generate from the title" instruction the API
         resolves; SEO overrides clear to null so the fallback applies. */
      slug: values.slug?.trim() ?? '',
      seoTitle: values.seoTitle?.trim() || null,
      seoDescription: values.seoDescription?.trim() || null,
      images: values.images,
      videoUrl: values.videoUrl || null,
      weightGrams: values.weightGrams ?? null,
      packagedWeightGrams: values.packagedWeightGrams ?? null,
      preparationDays: values.preparationDays ?? null,
      keywords: splitKeywords(values.keywords),
      price: values.price,
      discount: values.discount,
      stock: values.stock,
      categoryIds: values.categoryIds,
      brandId: values.brandId,
      isFeatured: Boolean(values.isFeatured),
      isFastDelivery: Boolean(values.isFastDelivery),
      isPhysical: values.isPhysical ?? true,
      isAvailable,
      status: isAvailable ? PUBLISHED_2 : DRAFT_2,
      attributeValues: toApiAttributeValues(values.attributes),
      options: toApiOptions(values.options),
      variants: toApiVariants(values.options, values.variants),
   }
}

const STEP_LABEL_KEYS = {
   basic: 'wizardStepBasic',
   media: 'wizardStepMedia',
   pricing: 'wizardStepPricing',
   organization: 'wizardStepOrg',
   specs: 'wizardStepSpecs',
   variants: 'wizardStepVariants',
   review: 'wizardStepReview',
} as const

const FORM_STEPS = wizardSteps.length

interface ProductFormProps {
   // `null` is the create-form state; retain it explicitly for generated Prisma types.
   // eslint-disable-next-line @typescript-eslint/no-redundant-type-constituents -- generated Prisma type is unavailable to local lint without postinstall
   initialData: ProductWizardData | null
   categories: Category[]
   brands: Brand[]
}

/**
 * The step body for everything except `review`.
 *
 * A lookup keeps the main component's conditional count down: it was already
 * at the complexity ceiling, and the two new steps pushed it over. `review`
 * is handled at the call site because it needs `jumpTo`.
 */
function StepBody({
   step,
   form,
   categories,
   brands,
   loading,
   productId,
   onCategoryCreated,
   onSelectCategory,
}: Readonly<{
   step: Exclude<WizardStep, 'review'>
   productId?: string
   form: ReturnType<typeof useForm<ProductFormValues>>
   categories: ProductFormProps['categories']
   brands: ProductFormProps['brands']
   loading: boolean
   onCategoryCreated: () => void
   onSelectCategory: () => void
}>) {
   switch (step) {
      case MEDIA: {
         return <StepMedia form={form} disabled={loading} />
      }
      case PRICING: {
         return <StepPricing form={form} disabled={loading} />
      }
      case ORGANIZATION: {
         return (
            <StepOrganization
               form={form}
               categories={categories}
               disabled={loading}
               onCategoryCreated={onCategoryCreated}
            />
         )
      }
      case SPECS: {
         return (
            <StepSpecs
               form={form}
               disabled={loading}
               onSelectCategory={onSelectCategory}
            />
         )
      }
      case VARIANTS: {
         return <StepVariants form={form} disabled={loading} />
      }
      default: {
         /* The brand quick-add refreshes the whole route; `onCategoryCreated`
            is the same callback under the name the step uses. */
         return (
            <StepBasic
               form={form}
               brands={brands}
               disabled={loading}
               productId={productId}
               onBrandCreated={onCategoryCreated}
            />
         )
      }
   }
}

export const ProductForm: React.FC<ProductFormProps> = ({
   initialData,
   categories,
   brands,
}) => {
   const t = useTranslations(MESSAGE_NAMESPACE.adminProducts)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const params = useParams()
   const router = useRouter()

   const [deleteOpen, setDeleteOpen] = React.useState(false)
   const [menuOpen, setMenuOpen] = React.useState(false)
   const [loading, setLoading] = React.useState(false)
   const [stepIndex, setStepIndex] = React.useState(0)
   /**
    * Highest step the user has legitimately reached; gates forward jumps.
    *
    * Editing an existing product starts with every step reachable: the
    * product already exists, so forcing a walk through each step to fix one
    * price is pure friction — and saving still validates the whole form and
    * jumps to the first failing step. Creating keeps the gate, because a
    * fresh form has nothing valid to jump ahead with.
    */
   const [furthest, setFurthest] = React.useState(
      initialData ? FORM_STEPS - 1 : 0
   )

   const menuRef = React.useRef<HTMLDivElement>(null)

   const title = initialData ? t('editTitle') : t('createTitle')
   const description = initialData ? t('editDesc') : t('createDesc')
   const step = wizardSteps[stepIndex]
   const isLastStep = step === REVIEW

   const defaultValues: ProductFormValues = React.useMemo(
      () =>
         initialData
            ? {
                 title: initialData.title,
                 description: initialData.description ?? '',
                 slug: initialData.slug ?? '',
                 seoTitle: initialData.seoTitle ?? '',
                 seoDescription: initialData.seoDescription ?? '',
                 keywords: (initialData.keywords ?? []).join(VALUE_),
                 images: initialData.images,
                 videoUrl: initialData.videoUrl ?? null,
                 weightGrams: initialData.weightGrams ?? null,
                 packagedWeightGrams: initialData.packagedWeightGrams ?? null,
                 preparationDays: initialData.preparationDays ?? null,
                 price: initialData.price,
                 discount: initialData.discount,
                 stock: initialData.stock,
                 categoryIds: initialData.categories.map(
                    (category) => category.id
                 ),
                 brandId: initialData.brandId,
                 isFeatured: initialData.isFeatured,
                 isFastDelivery: initialData.isFastDelivery,
                 isPhysical: initialData.isPhysical,
                 attributes: attributeDraftsFromRows(
                    initialData.attributeValues
                 ),
                 options: optionAxesFromOptions(initialData.options),
                 variants: variantRowsFromVariants(
                    initialData.options,
                    initialData.variants
                 ),
              }
            : {
                 title: '',
                 description: '',
                 slug: '',
                 seoTitle: '',
                 seoDescription: '',
                 keywords: '',
                 images: [],
                 videoUrl: null,
                 weightGrams: null,
                 packagedWeightGrams: null,
                 preparationDays: null,
                 price: 0,
                 discount: 0,
                 stock: 0,
                 categoryIds: [],
                 brandId: '',
                 isFeatured: false,
                 isFastDelivery: false,
                 isPhysical: true,
                 attributes: [],
                 options: [],
                 variants: [],
              },
      [initialData]
   )

   const form = useForm<ProductFormValues>({
      resolver: zodResolver(
         formSchema
      ) as unknown as Resolver<ProductFormValues>,
      defaultValues,
   })
   useUnsavedChangesGuard(form.formState.isDirty && !loading)

   /* Close the ⋯ menu on an outside click, like every other menu in the panel. */
   React.useEffect(() => {
      if (!menuOpen) return
      const onPointerDown = (event: MouseEvent) => {
         if (!menuRef.current?.contains(event.target as Node))
            setMenuOpen(false)
      }
      const onKeyDown = (event: KeyboardEvent) => {
         if (event.key === ESCAPE) setMenuOpen(false)
      }
      document.addEventListener(MOUSEDOWN, onPointerDown)
      document.addEventListener(KEYDOWN, onKeyDown)
      return () => {
         document.removeEventListener(MOUSEDOWN, onPointerDown)
         document.removeEventListener(KEYDOWN, onKeyDown)
      }
   }, [menuOpen])

   /**
    * Move to a step. Forward motion is only allowed up to the furthest step
    * already reached (every step, when editing) — validation itself runs on
    * save, which jumps back to the first failing step.
    */
   const gotoStep = React.useCallback(
      (index: number) => {
         const next = Math.min(Math.max(index, 0), FORM_STEPS - 1)
         setStepIndex((previous) => {
            const target = next > previous ? Math.min(next, furthest) : next
            return target
         })
      },
      [furthest]
   )

   /** Jump from a review «ویرایش» button or the checklist — unvalidated on purpose. */
   const jumpTo = React.useCallback((name: WizardStep) => {
      const index = wizardSteps.indexOf(name)
      setFurthest((current) => Math.max(current, index))
      setStepIndex(index)
   }, [])

   const reachable = React.useCallback(
      (index: number) => index <= furthest,
      [furthest]
   )

   /* Only ever called from the form's submit while a non-review step is on
      screen — the review step's own submit path is `submitWith`. */
   const handleNext = async () => {
      const current = wizardSteps[stepIndex] as Exclude<WizardStep, 'review'>
      const fields = stepFields[current]
      const valid = await form.trigger(fields)
      if (valid) {
         const next = Math.min(stepIndex + 1, FORM_STEPS - 1)
         setFurthest((previous) => Math.max(previous, next))
         setStepIndex(next)
      }
   }

   const submit = async (values: ProductFormValues, isAvailable: boolean) => {
      try {
         setLoading(true)
         const payload = buildPayload(values, isAvailable)
         const formatApiAdminProductsLine344 = () => {
            const formatted =
               `/api/admin/products/${String(params.productId)}` as const
            return formatted
         }
         const url = initialData
            ? formatApiAdminProductsLine344()
            : API_ADMIN_PRODUCTS
         const response = await fetch(url, {
            method: initialData ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify(payload),
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) {
            /* 422 = the server's required-attributes gate fired on publish:
               name the missing specs and send the admin back to that step. */
            const body = (await response.json().catch(() => ({}))) as {
               message?: string
               missing?: string[]
            }
            const saveError = productSaveError(body, response.status)
            if (saveError) {
               toast.error(
                  saveError.names
                     ? t(saveError.toastKey, {
                          names: saveError.names.join(runtimeT('joinLine330')),
                       })
                     : t(saveError.toastKey)
               )
               jumpTo(saveError.step)
               return
            }
            throw new Error(PRODUCT_SAVE_FAILED)
         }

         const saved = (await response.json().catch(() => null)) as {
            id?: string
            title?: string
         } | null
         router.refresh()
         router.push(ADMIN_PRODUCTS)
         let toastMessage = t('draftSavedToast')
         if (isAvailable) {
            toastMessage = initialData ? t('updatedToast') : t('createdToast')
         }
         const savedId = saved?.id ?? initialData?.id
         if (isAvailable && savedId) {
            /* Publishing is the moment the admin wants to see the result in
               the shop, so the success toast carries the storefront link
               instead of leaving them to hunt the row in the list. */
            const href = productPath(savedId, saved?.title ?? values.title)
            toast(
               (toastState) => (
                  <span className="bg-card text-card-foreground shadow-popover flex items-center gap-3 rounded-lg border border-border px-4 py-3 text-sm">
                     <span>{toastMessage}</span>
                     <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="text-primary font-semibold whitespace-nowrap underline-offset-4 hover:underline"
                     >
                        {t('viewInStore')}
                     </a>
                     <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                           toast.dismiss(toastState.id)
                        }}
                     >
                        {commonT(CLOSE)}
                     </Button>
                  </span>
               ),
               { duration: 8000 }
            )
         } else {
            toast.success(toastMessage)
         }
      } catch {
         toast.error(commonT(GENERIC_ERROR))
      } finally {
         setLoading(false)
      }
   }

   const firstInvalidStep = (errors: FieldErrors<ProductFormValues>) =>
      wizardSteps
         .slice(0, -1) /* the review step has no fields to validate */
         .findIndex((name) =>
            stepFields[name as Exclude<WizardStep, 'review'>].some(
               (field) => field in errors
            )
         )

   /* Validate everything; when a hidden field is invalid, jump to its step. */
   const submitWith = (isAvailable: boolean) => {
      void form.handleSubmit(
         (values) => submit(values, isAvailable),
         (errors) => {
            const index = firstInvalidStep(errors)

            /* v8 ignore next -- every schema error maps to a wizard step, so an unknown index never occurs */
            if (index !== -1) {
               setFurthest((current) => Math.max(current, index))
               setStepIndex(index)
            }
         }
      )()
   }

   const onDelete = async () => {
      try {
         setLoading(true)
         const formatApiAdminProductsLine414 =
            `/api/admin/products/${String(params.productId)}` as const
         const response = await fetch(formatApiAdminProductsLine414, {
            method: HTTP_DELETE_METHOD,
            cache: FETCH_CACHE_NO_STORE,
         })
         if (!response.ok) throw new Error(PRODUCT_DELETE_FAILED)
         const result = (await response.json()) as { archived?: boolean }

         router.refresh()
         router.push(ADMIN_PRODUCTS)
         toast.success(result.archived ? t('archivedToast') : t('deletedToast'))
      } catch {
         toast.error(commonT(GENERIC_ERROR))
      } finally {
         setLoading(false)
         setDeleteOpen(false)
      }
   }

   /* `form.watch()` reads the whole form on every render, which React Compiler
      cannot memoise — it bails out of compiling the component. `useWatch`
      subscribes to the same values through the supported hook. */
   const values = useWatch({ control: form.control }) as ProductFormValues

   const readiness = [
      {
         label: t('readinessTitleItem'),
         done: Boolean(values.title?.trim()),
         stepId: 'basic',
      },
      {
         label: t('readinessImageItem'),
         done: (values.images?.length ?? 0) > 0,
         stepId: 'media',
      },
      {
         label: t('readinessPriceItem'),
         done: (values.price ?? 0) > 0,
         stepId: 'pricing',
      },
      {
         label: t('readinessCategoryItem'),
         /* The memo always seeds this as an array, so there is no missing
            case to guard — `?? 0` here would be dead code. */
         done: values.categoryIds.length > 0,
         stepId: 'organization',
      },
      {
         label: t('readinessBrandItem'),
         done: Boolean(values.brandId),
         stepId: 'basic',
      },
   ]

   const steps = wizardSteps.map((name) => ({
      id: name,
      label: t(STEP_LABEL_KEYS[name]),
   }))

   return (
      <>
         <ConfirmDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            title={t('wizardDeleteTitle')}
            /* v8 ignore next -- the dialog only opens from the menu, where initialData exists */
            description={t('wizardDeleteDescription', {
               name: initialData?.title ?? '',
            })}
            confirmLabel={t('wizardDeleteAction')}
            loading={loading}
            onConfirm={() => void onDelete()}
         />

         <div className="mx-auto w-full max-w-360 pb-12">
            <div className="px-4 pt-2 sm:px-6 lg:px-8">
               <AdminPageHeader
                  title={title}
                  description={description}
                  backHref="/admin/products"
                  backLabel={t('backToList')}
                  actions={
                     initialData ? (
                        <div ref={menuRef} className="relative">
                           <Button
                              variant="ghost"
                              size="icon"
                              disabled={loading}
                              aria-label={t('wizardMoreActions')}
                              aria-expanded={menuOpen}
                              aria-haspopup="menu"
                              onClick={() => {
                                 setMenuOpen((value) => !value)
                              }}
                           >
                              <EllipsisVerticalIcon
                                 className="size-4"
                                 aria-hidden
                              />
                           </Button>
                           {menuOpen ? (
                              <div
                                 role="menu"
                                 className="bg-popover text-popover-foreground shadow-popover absolute end-0 top-full z-30 mt-1 w-44 rounded-sm border border-border p-1"
                              >
                                 <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    role="menuitem"
                                    className="text-destructive hover:bg-destructive/10 flex h-9 w-full cursor-pointer items-center justify-start gap-2 rounded-sm px-2.5 text-xs font-normal"
                                    onClick={() => {
                                       setMenuOpen(false)
                                       setDeleteOpen(true)
                                    }}
                                 >
                                    <Trash2Icon
                                       className="size-4"
                                       aria-hidden
                                    />
                                    {t('wizardDeleteAction')}
                                 </Button>
                              </div>
                           ) : null}
                        </div>
                     ) : undefined
                  }
               />
            </div>

            {/* The stepper sits inside the scroll column, so it can stick under
                the 56px top bar. On mobile it condenses to one line. */}
            <WizardStepper
               steps={steps}
               current={stepIndex}
               reachable={reachable}
               label={t('wizardStepOf', {
                  step: nf.format(stepIndex + 1),
                  total: nf.format(FORM_STEPS),
               })}
               onSelect={gotoStep}
               className="mt-3"
            />

            {/* Mobile progress line: the rail's labels are too wide to all fit,
                so the sentence says where you are in words. */}
            <p className="text-muted-foreground mt-2 px-4 text-xs sm:hidden">
               {t('wizardMobileProgress', {
                  step: nf.format(stepIndex + 1),
                  total: nf.format(FORM_STEPS),
                  label: t(STEP_LABEL_KEYS[step]),
               })}
            </p>

            <Form {...form}>
               <form
                  onSubmit={(event) => {
                     event.preventDefault()
                     if (isLastStep) {
                        submitWith(true)
                     } else {
                        void handleNext()
                     }
                  }}
                  onKeyDown={(event) => {
                     /* Enter advances early steps, never submits: only
                        the final save/publish button does. */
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
                  className="mt-4 grid grid-cols-1 items-start gap-6 px-4 sm:px-6 lg:grid-cols-(--grid-wizard) lg:px-8"
               >
                  <div className="flex min-w-0 flex-col gap-5">
                     <div className="lg:hidden">
                        <ProductSeoScore values={values} />
                     </div>
                     {step === REVIEW ? (
                        <StepReview
                           form={form}
                           categories={categories}
                           brands={brands}
                           onEditStep={jumpTo}
                        />
                     ) : (
                        <StepBody
                           step={step}
                           productId={initialData?.id}
                           form={form}
                           categories={categories}
                           brands={brands}
                           loading={loading}
                           onCategoryCreated={() => {
                              router.refresh()
                           }}
                           onSelectCategory={() => {
                              jumpTo(ORGANIZATION)
                           }}
                        />
                     )}
                  </div>

                  {/* Sticky companion: what the shopper will see, and what is
                      still missing. Hidden on a phone, where it would push the
                      form below the fold for no benefit. */}
                  {/* `top-20`, not `top-32`: the topbar sits *outside* the
                     scroll container, so nothing extra needs clearing. 128px of
                     assumed chrome left the preview card floating below the fold. */}
                  <aside className="top-20 hidden flex-col gap-5 lg:sticky lg:flex">
                     <ProductPreviewCard
                        title={values.title ?? ''}
                        price={values.price ?? 0}
                        discount={values.discount ?? 0}
                        images={values.images ?? []}
                        brand={
                           brands.find((b) => b.id === values.brandId)?.title
                        }
                        published={Boolean(initialData?.isAvailable)}
                     />
                     <ProductSeoScore values={values} />
                     <ReadinessChecklist
                        items={readiness}
                        onJump={(stepId) => {
                           jumpTo(stepId as WizardStep)
                        }}
                     />
                  </aside>

                  {/* The action bar spans both columns and sticks to the
                      bottom, so «ذخیره و انتشار» is never scrolled away. */}
                  <div className="bg-background/95 sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:col-span-2 lg:-mx-8 lg:px-8">
                     <Button
                        type="button"
                        variant="ghost"
                        disabled={loading || stepIndex === 0}
                        onClick={() => {
                           gotoStep(stepIndex - 1)
                        }}
                     >
                        {t('wizardBack')}
                     </Button>
                     <div className="flex flex-wrap items-center gap-2">
                        {isLastStep ? (
                           <>
                              <Button
                                 type="button"
                                 variant="outline"
                                 loading={loading}
                                 loadingLabel={commonT(SAVING)}
                                 onClick={() => {
                                    submitWith(false)
                                 }}
                              >
                                 {t('saveDraft')}
                              </Button>
                              <Button
                                 key="wizard-submit"
                                 type="submit"
                                 loading={loading}
                                 loadingLabel={commonT(SAVING)}
                              >
                                 {initialData
                                    ? commonT(SAVE_CHANGES)
                                    : t('publish')}
                              </Button>
                           </>
                        ) : (
                           /* Say where the button goes — «بعدی: تصاویر» —
                              without borrowing the stepper pill's exact
                              accessible name, which a screen reader would
                              then see twice. */
                           <Button
                              key="wizard-continue"
                              type="button"
                              loading={loading}
                              loadingLabel={commonT(SAVING)}
                              onClick={(event) => {
                                 event.preventDefault()
                                 void handleNext()
                              }}
                           >
                              {t('wizardNextTo', {
                                 label: t(
                                    STEP_LABEL_KEYS[
                                       wizardSteps[
                                          Math.min(
                                             stepIndex + 1,
                                             FORM_STEPS - 1
                                          )
                                       ]
                                    ]
                                 ),
                              })}
                           </Button>
                        )}
                     </div>
                  </div>
               </form>
            </Form>
         </div>
      </>
   )
}
/* eslint-enable jsx-a11y/no-noninteractive-element-interactions -- Enter shortcut for inner fields */
