'use client'

import { JalaliDateRangeField } from '@/components/admin/shared/jalali-date-range-field'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import { CheckIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import { useRouter } from 'next/navigation'
import { type ReactNode, type SyntheticEvent, useState } from 'react'
import { toast } from 'react-hot-toast'

const PERSIAN_LOCALE = 'fa' as const
const ADMIN_CODES = 'adminCodes' as const
const COMMON = 'common' as const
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

const TEHRAN_START = 'T00:00:00.000+03:30'
const TEHRAN_END = 'T23:59:59.999+03:30'

/** Label-over-control field — the label is part of the hit target. */
function Field({
   label,
   children,
   className,
}: Readonly<{ label: string; children: ReactNode; className?: string }>) {
   return (
      <label className={cn('block', className)}>
         <span className="mb-1.5 block text-2xs leading-4 font-medium text-muted-foreground">
            {label}
         </span>
         {children}
      </label>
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

export function CodeForm() {
   const router = useRouter()
   const [saving, setSaving] = useState(false)
   const [form, setForm] = useState(initialForm)
   const [from, setFrom] = useState('')
   const [to, setTo] = useState('')

   const canSubmit = Boolean(from && to) && !saving

   async function createCode(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      if (!from || !to) return
      setSaving(true)
      try {
         const response = await fetch(API_ADMIN_CODES, {
            method: HTTP_POST_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               ...form,
               code: form.code.trim().toUpperCase(),
               description: form.description.trim() || null,
               percent: Number(form.percent),
               stock: Number(form.stock),
               maxDiscountAmount: Number(form.maxDiscountAmount),
               minOrderAmount: Number(form.minOrderAmount),
               maxUsesPerUser: Number(form.maxUsesPerUser),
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
      <div className="space-y-4 py-5 sm:py-6">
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
            className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:p-5 md:grid-cols-3"
         >
            <Field label={codesT(CODE_LABEL)}>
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
            <Field label={codesT(PERCENT_LABEL)}>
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
            <Field label={codesT(STOCK_LABEL)}>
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
            <Field label={codesT(MAX_AMOUNT_LABEL)}>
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
            <Field label={codesT(MIN_ORDER_AMOUNT_LABEL)}>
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
            <Field label={codesT(MAX_USES_PER_USER_LABEL)}>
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

            <Field label={codesT(VALIDITY_LABEL)} className="md:col-span-2">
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

            <div className="flex items-end md:col-span-3">
               <Button type="submit" disabled={!canSubmit}>
                  <CheckIcon className="me-2 h-4 w-4" aria-hidden="true" />
                  {saving ? commonT(SAVING) : codesT(SUBMIT_CREATE)}
               </Button>
            </div>
         </form>
      </div>
   )
}
