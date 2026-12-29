'use client'
import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { JalaliDateRangeField } from '@/components/admin/shared/jalali-date-range-field'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Input } from '@/components/admin/ui/input'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import { parseLocalizedInteger } from '@/lib/digits'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { useRouter } from 'next/navigation'
import {
   type ReactElement,
   type ReactNode,
   type SyntheticEvent,
   cloneElement,
   isValidElement,
   useId,
   useState,
} from 'react'
import { toast } from 'react-hot-toast'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_CODES = 'adminCodes' as const
const COMMON = 'common' as const
const ADMIN_WIZARD = 'adminWizard' as const
const API_ADMIN_CODES = '/api/admin/codes' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const ERR_DUPLICATE = 'errDuplicate' as const
const ERR_INVALID = 'errInvalid' as const
const ERR_CREATE_FAILED = 'errCreateFailed' as const
const CREATED_SUCCESS = 'createdSuccess' as const
const ADMIN_CODES_2 = '/admin/codes' as const
const ERR_CREATE_FALLBACK = 'errCreateFallback' as const
const NEW_BACK = 'newBack' as const
const NEW_TITLE = 'newTitle' as const
const NEW_DESCRIPTION = 'newDescription' as const
const CODE_LABEL = 'codeLabel' as const
const CODE_PLACEHOLDER = 'codePlaceholder' as const
const PERCENT_LABEL = 'percentLabel' as const
const PERCENT = 'percent' as const
const STOCK_LABEL = 'stockLabel' as const
const STOCK = 'stock' as const
const MAX_AMOUNT_LABEL = 'maxAmountLabel' as const
const MAX_DISCOUNT_AMOUNT = 'maxDiscountAmount' as const
const MIN_ORDER_AMOUNT_LABEL = 'minOrderAmountLabel' as const
const MIN_ORDER_AMOUNT = 'minOrderAmount' as const
const MAX_USES_PER_USER_LABEL = 'maxUsesPerUserLabel' as const
const MAX_USES_PER_USER = 'maxUsesPerUser' as const
const VALIDITY_LABEL = 'validityLabel' as const
const VALIDITY_PLACEHOLDER = 'validityPlaceholder' as const
const DESCRIPTION_LABEL = 'descriptionLabel' as const
const DESCRIPTION = 'description' as const
const DESCRIPTION_PLACEHOLDER = 'descriptionPlaceholder' as const
const SAVING = 'saving' as const
const SUBMIT_CREATE = 'submitCreate' as const

const codesT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_CODES,
})
const commonT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: COMMON,
})
const wizardT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: ADMIN_WIZARD,
})

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
const df = new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE, {
   dateStyle: 'medium',
   timeZone: TEHRAN_TIME_ZONE,
})

const TEHRAN_START = 'T00:00:00.000+03:30'
const TEHRAN_END = 'T23:59:59.999+03:30'

/** Label-over-control field — the label is part of the hit target. */
function Field({
   label,
   children,
   className,
   required = false,
   error,
}: Readonly<{
   label: string
   children: ReactNode
   className?: string
   required?: boolean
   error?: string
}>) {
   const controlId = useId()
   return (
      <div className={cn('block min-w-0', className)}>
         {/* Mark beside the label text, not inside it, so the accessible
             name stays exactly the label. */}
         <span className="mb-1.5 flex items-center text-2xs leading-4 font-medium text-muted-foreground">
            <label htmlFor={controlId}>{label}</label>
            {required ? (
               <span aria-hidden="true" className="text-destructive">
                  {' *'}
               </span>
            ) : null}
         </span>
         {isValidElement(children)
            ? cloneElement(children as ReactElement<{ id?: string }>, {
                 id: controlId,
              })
            : children}
         {error ? (
            <span
               role="alert"
               className="mt-1.5 block text-xs font-medium text-destructive"
            >
               {error}
            </span>
         ) : null}
      </div>
   )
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

const initialForm = {
   code: '',
   description: '',
   percent: '10',
   stock: '10',
   maxDiscountAmount: '500000',
   minOrderAmount: '0',
   maxUsesPerUser: '1',
}

type CodeFormNumbers = ReturnType<typeof parseCodeFormNumbers>

/* Persian digits and thousand separators parse properly; empty or invalid
   input is a validation error, never a silent 0. The one exception is
   minOrderAmount: empty means «no minimum», which the schema stores as 0. */
function parseCodeFormNumbers(form: typeof initialForm) {
   return {
      percent: parseLocalizedInteger(form.percent),
      stock: parseLocalizedInteger(form.stock),
      maxDiscountAmount: parseLocalizedInteger(form.maxDiscountAmount),
      minOrderAmount:
         form.minOrderAmount.trim() === ''
            ? 0
            : parseLocalizedInteger(form.minOrderAmount),
      maxUsesPerUser: parseLocalizedInteger(form.maxUsesPerUser),
   }
}

function codeFormValidity(form: typeof initialForm, parsed: CodeFormNumbers) {
   const percentValid =
      parsed.percent !== null && parsed.percent >= 1 && parsed.percent <= 100
   const maxAmountValid =
      parsed.maxDiscountAmount !== null && parsed.maxDiscountAmount >= 1
   return {
      percentValid,
      maxAmountValid,
      pricingValid:
         form.code.trim().length >= 3 &&
         percentValid &&
         maxAmountValid &&
         parsed.minOrderAmount !== null,
   }
}

/* Field-level Persian reasons, shown after «ادامه» is refused — never a
   silent gate. */
function codeFormErrors(
   form: typeof initialForm,
   parsed: CodeFormNumbers,
   percentValid: boolean,
   maxAmountValid: boolean,
   from: string,
   to: string
) {
   const pricingErrors = {
      code:
         form.code.trim().length >= 3 ? undefined : codesT('errCodeRequired'),
      percent: percentValid ? undefined : codesT('errPercentRange'),
      maxDiscountAmount: maxAmountValid ? undefined : codesT('errMaxAmount'),
      minOrderAmount:
         parsed.minOrderAmount === null ? codesT('errMinOrder') : undefined,
   }
   const validityErrors = {
      stock: parsed.stock === null ? codesT('errStock') : undefined,
      maxUsesPerUser:
         parsed.maxUsesPerUser === null ? codesT('errMaxUses') : undefined,
      validity: from && to ? undefined : codesT('errValidityRequired'),
   }
   return { pricingErrors, validityErrors }
}

export function CodeForm() {
   const router = useRouter()
   const [saving, setSaving] = useState(false)
   const [form, setForm] = useState(initialForm)
   const [from, setFrom] = useState('')
   const [to, setTo] = useState('')
   const [attempted, setAttempted] = useState<ReadonlySet<string>>(new Set())

   const isDirty =
      JSON.stringify(form) !== JSON.stringify(initialForm) ||
      Boolean(from || to)
   useUnsavedChangesGuard(isDirty && !saving, commonT('unsavedChanges'))

   const parsed = parseCodeFormNumbers(form)
   const { percentValid, maxAmountValid, pricingValid } = codeFormValidity(
      form,
      parsed
   )
   const validityValid =
      Boolean(from && to) &&
      parsed.stock !== null &&
      parsed.maxUsesPerUser !== null
   const { pricingErrors, validityErrors } = codeFormErrors(
      form,
      parsed,
      percentValid,
      maxAmountValid,
      from,
      to
   )
   const attempt = (id: string, valid: boolean) => {
      setAttempted((previous) => new Set(previous).add(id))
      return valid
   }

   async function createCode(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      if (!pricingValid || !validityValid) {
         toast.error(codesT(ERR_INVALID))
         return
      }
      setSaving(true)
      try {
         const response = await fetch(API_ADMIN_CODES, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               ...form,
               code: form.code.trim().toUpperCase(),
               description: form.description.trim() || null,
               percent: parsed.percent,
               stock: parsed.stock,
               maxDiscountAmount: parsed.maxDiscountAmount,
               minOrderAmount: parsed.minOrderAmount,
               maxUsesPerUser: parsed.maxUsesPerUser,
               startDate: new Date(`${from}${TEHRAN_START}`).toISOString(),
               endDate: new Date(`${to}${TEHRAN_END}`).toISOString(),
            }),
         })
         if (!response.ok) {
            const result = (await response.json().catch(() => null)) as {
               message?: string
            } | null
            const errorMessages: Record<string, string> = {
               DISCOUNT_CODE_ALREADY_EXISTS: codesT(ERR_DUPLICATE),
               INVALID_DISCOUNT_CODE: codesT(ERR_INVALID),
            }

            toast.error(
               (result?.message && errorMessages[result.message]) ||
                  codesT(ERR_CREATE_FAILED)
            )
            return
         }
         toast.success(codesT(CREATED_SUCCESS))
         router.push(ADMIN_CODES_2)
         router.refresh()
      } catch {
         toast.error(codesT(ERR_CREATE_FALLBACK))
      } finally {
         setSaving(false)
      }
   }

   const patch =
      (key: keyof typeof initialForm) =>
      (event: React.ChangeEvent<HTMLInputElement>) => {
         setForm({ ...form, [key]: event.target.value })
      }

   return (
      <div className="w-full max-w-full min-w-0 space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            backHref="/admin/codes"
            backLabel={codesT(NEW_BACK)}
            title={codesT(NEW_TITLE)}
            description={codesT(NEW_DESCRIPTION)}
         />

         <form
            onSubmit={(event) => {
               void createCode(event)
            }}
         >
            <AdminWizard
               loading={saving}
               submitLabel={saving ? commonT(SAVING) : codesT(SUBMIT_CREATE)}
               steps={[
                  {
                     id: 'pricing',
                     label: wizardT('pricing'),
                     validate: () => attempt('pricing', pricingValid),
                     hasError: attempted.has('pricing') && !pricingValid,
                     content: (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                           <Field
                              label={codesT(CODE_LABEL)}
                              required
                              error={
                                 attempted.has('pricing')
                                    ? pricingErrors.code
                                    : undefined
                              }
                           >
                              <Input
                                 required
                                 dir="ltr"
                                 minLength={3}
                                 maxLength={40}
                                 value={form.code}
                                 onChange={(event) => {
                                    setForm({
                                       ...form,
                                       code: event.target.value.toUpperCase(),
                                    })
                                 }}
                                 placeholder={codesT(CODE_PLACEHOLDER)}
                                 autoComplete="off"
                                 className="h-10 uppercase"
                              />
                           </Field>
                           <Field
                              label={codesT(PERCENT_LABEL)}
                              required
                              error={
                                 attempted.has('pricing')
                                    ? pricingErrors.percent
                                    : undefined
                              }
                           >
                              <Input
                                 required
                                 type="number"
                                 min={1}
                                 max={100}
                                 inputMode="numeric"
                                 value={form.percent}
                                 onChange={patch(PERCENT)}
                                 className="h-10"
                              />
                           </Field>
                           <Field
                              label={codesT(MAX_AMOUNT_LABEL)}
                              required
                              error={
                                 attempted.has('pricing')
                                    ? pricingErrors.maxDiscountAmount
                                    : undefined
                              }
                           >
                              <Input
                                 required
                                 type="number"
                                 min={1}
                                 inputMode="numeric"
                                 value={form.maxDiscountAmount}
                                 onChange={patch(MAX_DISCOUNT_AMOUNT)}
                                 className="h-10"
                              />
                           </Field>
                           <Field
                              label={codesT(MIN_ORDER_AMOUNT_LABEL)}
                              required
                              error={
                                 attempted.has('pricing')
                                    ? pricingErrors.minOrderAmount
                                    : undefined
                              }
                           >
                              <Input
                                 required
                                 type="number"
                                 min={0}
                                 inputMode="numeric"
                                 value={form.minOrderAmount}
                                 onChange={patch(MIN_ORDER_AMOUNT)}
                                 className="h-10"
                              />
                           </Field>
                        </div>
                     ),
                  },
                  {
                     id: 'validity',
                     label: wizardT('validity'),
                     validate: () => attempt('validity', validityValid),
                     hasError: attempted.has('validity') && !validityValid,
                     content: (
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                           <Field
                              label={codesT(STOCK_LABEL)}
                              required
                              error={
                                 attempted.has('validity')
                                    ? validityErrors.stock
                                    : undefined
                              }
                           >
                              <Input
                                 required
                                 type="number"
                                 min={0}
                                 inputMode="numeric"
                                 value={form.stock}
                                 onChange={patch(STOCK)}
                                 className="h-10"
                              />
                           </Field>
                           <Field
                              label={codesT(MAX_USES_PER_USER_LABEL)}
                              required
                              error={
                                 attempted.has('validity')
                                    ? validityErrors.maxUsesPerUser
                                    : undefined
                              }
                           >
                              <Input
                                 required
                                 type="number"
                                 min={0}
                                 inputMode="numeric"
                                 value={form.maxUsesPerUser}
                                 onChange={patch(MAX_USES_PER_USER)}
                                 className="h-10"
                              />
                           </Field>
                           <Field
                              label={codesT(VALIDITY_LABEL)}
                              className="md:col-span-2"
                              required
                              error={
                                 attempted.has('validity')
                                    ? validityErrors.validity
                                    : undefined
                              }
                           >
                              <JalaliDateRangeField
                                 value={{ from: from || null, to: to || null }}
                                 onChange={({ from: nextFrom, to: nextTo }) => {
                                    setFrom(nextFrom ?? '')
                                    setTo(nextTo ?? '')
                                 }}
                                 label={codesT(VALIDITY_LABEL)}
                                 placeholder={codesT(VALIDITY_PLACEHOLDER)}
                                 allowFutureDays
                                 clearable
                                 triggerClassName="min-h-10 w-full"
                              />
                           </Field>
                           <Field label={codesT(DESCRIPTION_LABEL)}>
                              <Input
                                 value={form.description}
                                 onChange={patch(DESCRIPTION)}
                                 placeholder={codesT(DESCRIPTION_PLACEHOLDER)}
                                 maxLength={100}
                                 autoComplete="off"
                                 className="h-10"
                              />
                           </Field>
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
                                 label={codesT(CODE_LABEL)}
                                 value={form.code}
                              />
                              <ReviewRow
                                 label={codesT(PERCENT_LABEL)}
                                 value={nf.format(parsed.percent ?? 0)}
                              />
                              <ReviewRow
                                 label={codesT(MAX_AMOUNT_LABEL)}
                                 value={nf.format(
                                    parsed.maxDiscountAmount ?? 0
                                 )}
                              />
                              <ReviewRow
                                 label={codesT(MIN_ORDER_AMOUNT_LABEL)}
                                 value={nf.format(parsed.minOrderAmount ?? 0)}
                              />
                              <ReviewRow
                                 label={codesT(STOCK_LABEL)}
                                 value={nf.format(parsed.stock ?? 0)}
                              />
                              <ReviewRow
                                 label={codesT(MAX_USES_PER_USER_LABEL)}
                                 value={nf.format(parsed.maxUsesPerUser ?? 0)}
                              />
                              <ReviewRow
                                 label={codesT(VALIDITY_LABEL)}
                                 value={
                                    from && to
                                       ? `${df.format(new Date(from))} – ${df.format(new Date(to))}`
                                       : '—'
                                 }
                              />
                              <ReviewRow
                                 label={codesT(DESCRIPTION_LABEL)}
                                 value={form.description || '—'}
                              />
                           </dl>
                        </div>
                     ),
                  },
               ]}
            />
         </form>
      </div>
   )
}
