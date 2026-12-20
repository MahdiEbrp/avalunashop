'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { useTranslations } from 'next-intl'
import { type SyntheticEvent, useState } from 'react'

const CONTACT_FORM_NAMESPACE = 'contentInquiryForm'
const CONTACT_ENDPOINT = '/api/contact'
const POST_METHOD = 'POST'
const JSON_CONTENT_TYPE = 'application/json'
const CONTACT_REJECTED_ERROR = 'Contact request rejected'
const RESULT_STATUS = { success: 'success', error: 'error' } as const
const FIELD_LIMITS = {
   nameMin: 2,
   nameMax: 120,
   emailMax: 254,
   phoneMax: 20,
   subjectMin: 3,
   subjectMax: 160,
   messageMin: 10,
   messageMax: 5000,
   messageRows: 6,
} as const

export function ContactInquiryForm() {
   const t = useTranslations(CONTACT_FORM_NAMESPACE)
   const [pending, setPending] = useState(false)
   const [result, setResult] = useState<'success' | 'error' | null>(null)

   async function submit(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      setPending(true)
      setResult(null)
      const form = event.currentTarget
      const values = Object.fromEntries(new FormData(form).entries())
      try {
         const response = await fetch(CONTACT_ENDPOINT, {
            method: POST_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify(values),
         })
         if (!response.ok) throw new Error(CONTACT_REJECTED_ERROR)
         form.reset()
         setResult(RESULT_STATUS.success)
      } catch {
         setResult(RESULT_STATUS.error)
      } finally {
         setPending(false)
      }
   }

   return (
      <form
         onSubmit={(event) => {
            void submit(event)
         }}
         className="mt-6 space-y-4 rounded-xl border border-border p-4"
      >
         <h2 className="text-lg font-semibold">{t('heading')}</h2>
         <label className="block space-y-1">
            <span>{t('name')}</span>
            <ControlInput
               name="name"
               required
               minLength={FIELD_LIMITS.nameMin}
               maxLength={FIELD_LIMITS.nameMax}
               autoComplete="name"
               className="w-full rounded-md border border-input bg-card px-3 py-2"
            />
         </label>
         <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
               <span>{t('email')}</span>
               <ControlInput
                  name="email"
                  type="email"
                  maxLength={FIELD_LIMITS.emailMax}
                  autoComplete="email"
                  className="w-full rounded-md border border-input bg-card px-3 py-2"
               />
            </label>
            <label className="block space-y-1">
               <span>{t('phone')}</span>
               <ControlInput
                  name="phone"
                  type="tel"
                  maxLength={FIELD_LIMITS.phoneMax}
                  autoComplete="tel"
                  className="w-full rounded-md border border-input bg-card px-3 py-2"
               />
            </label>
         </div>
         <p className="text-sm text-muted-foreground">{t('contactRequired')}</p>
         <label className="block space-y-1">
            <span>{t('subject')}</span>
            <ControlInput
               name="subject"
               required
               minLength={FIELD_LIMITS.subjectMin}
               maxLength={FIELD_LIMITS.subjectMax}
               className="w-full rounded-md border border-input bg-card px-3 py-2"
            />
         </label>
         <label className="block space-y-1">
            <span>{t('message')}</span>
            <ControlTextarea
               name="message"
               required
               minLength={FIELD_LIMITS.messageMin}
               maxLength={FIELD_LIMITS.messageMax}
               rows={FIELD_LIMITS.messageRows}
               className="w-full rounded-md border border-input bg-card px-3 py-2"
            />
         </label>
         <label
            aria-hidden="true"
            className="absolute -left-2500 h-px w-px overflow-hidden"
            tabIndex={-1}
         >
            {t('website')}
            <ControlInput name="website" tabIndex={-1} autoComplete="off" />
         </label>
         <ButtonBase
            type="submit"
            disabled={pending}
            className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60"
         >
            {pending ? t('submitting') : t('submit')}
         </ButtonBase>
         {result === RESULT_STATUS.success && (
            <p role="status">{t('success')}</p>
         )}
         {result === RESULT_STATUS.error && <p role="alert">{t('error')}</p>}
      </form>
   )
}
