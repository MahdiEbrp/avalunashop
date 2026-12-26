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
         className="space-y-4 rounded-3xl bg-card p-6 shadow-sm sm:p-8"
      >
         <h2 className="text-xl font-bold">{t('heading')}</h2>
         <label className="block space-y-1">
            <span>{t('name')}</span>
            <ControlInput
               name="name"
               required
               minLength={FIELD_LIMITS.nameMin}
               maxLength={FIELD_LIMITS.nameMax}
               autoComplete="name"
               className="h-11 w-full rounded-xl border-transparent bg-muted/60 px-4 shadow-none transition-colors focus-visible:border-transparent focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none focus-visible:ring-0"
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
                  className="h-11 w-full rounded-xl border-transparent bg-muted/60 px-4 shadow-none transition-colors focus-visible:border-transparent focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none focus-visible:ring-0"
               />
            </label>
            <label className="block space-y-1">
               <span>{t('phone')}</span>
               <ControlInput
                  name="phone"
                  type="tel"
                  maxLength={FIELD_LIMITS.phoneMax}
                  autoComplete="tel"
                  className="h-11 w-full rounded-xl border-transparent bg-muted/60 px-4 shadow-none transition-colors focus-visible:border-transparent focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none focus-visible:ring-0"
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
               className="h-11 w-full rounded-xl border-transparent bg-muted/60 px-4 shadow-none transition-colors focus-visible:border-transparent focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none focus-visible:ring-0"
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
               className="w-full resize-y rounded-xl border-transparent bg-muted/60 px-4 py-3 leading-8 transition-colors focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none focus-visible:ring-0"
            />
         </label>
         {/* Honeypot. sr-only, never a huge negative offset: -left-2500
             stretched the RTL document ~10000px left of the content and
             mobile browsers opened /contact on that blank pale area. */}
         <label aria-hidden="true" className="sr-only" tabIndex={-1}>
            {t('website')}
            <ControlInput name="website" tabIndex={-1} autoComplete="off" />
         </label>
         <ButtonBase
            type="submit"
            disabled={pending}
            className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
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
