'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { type SyntheticEvent, useState } from 'react'

export function ContactInquiryForm() {
   const [pending, setPending] = useState(false)
   const [result, setResult] = useState<'success' | 'error' | null>(null)

   async function submit(event: SyntheticEvent<HTMLFormElement>) {
      event.preventDefault()
      setPending(true)
      setResult(null)
      const form = event.currentTarget
      const values = Object.fromEntries(new FormData(form).entries())
      try {
         const response = await fetch('/api/contact', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(values),
         })
         if (!response.ok) throw new Error('Contact request rejected')
         form.reset()
         setResult('success')
      } catch {
         setResult('error')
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
         <h2 className="text-lg font-semibold">ارسال پیام</h2>
         <label className="block space-y-1">
            <span>نام</span>
            <ControlInput
               name="name"
               required
               minLength={2}
               maxLength={120}
               autoComplete="name"
               className="w-full rounded-md border border-input bg-card px-3 py-2"
            />
         </label>
         <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
               <span>ایمیل (اختیاری)</span>
               <ControlInput
                  name="email"
                  type="email"
                  maxLength={254}
                  autoComplete="email"
                  className="w-full rounded-md border border-input bg-card px-3 py-2"
               />
            </label>
            <label className="block space-y-1">
               <span>تلفن (اختیاری)</span>
               <ControlInput
                  name="phone"
                  type="tel"
                  maxLength={20}
                  autoComplete="tel"
                  className="w-full rounded-md border border-input bg-card px-3 py-2"
               />
            </label>
         </div>
         <p className="text-sm text-muted-foreground">
            برای پاسخ‌گویی، وارد کردن ایمیل یا تلفن الزامی است.
         </p>
         <label className="block space-y-1">
            <span>موضوع</span>
            <ControlInput
               name="subject"
               required
               minLength={3}
               maxLength={160}
               className="w-full rounded-md border border-input bg-card px-3 py-2"
            />
         </label>
         <label className="block space-y-1">
            <span>پیام</span>
            <ControlTextarea
               name="message"
               required
               minLength={10}
               maxLength={5000}
               rows={6}
               className="w-full rounded-md border border-input bg-card px-3 py-2"
            />
         </label>
         <label
            aria-hidden="true"
            className="absolute -left-2500 h-px w-px overflow-hidden"
            tabIndex={-1}
         >
            وب‌سایت
            <ControlInput name="website" tabIndex={-1} autoComplete="off" />
         </label>
         <ButtonBase
            type="submit"
            disabled={pending}
            className="rounded-md bg-primary px-4 py-2 text-primary-foreground disabled:opacity-60"
         >
            {pending ? 'در حال ارسال…' : 'ارسال پیام'}
         </ButtonBase>
         {result === 'success' && (
            <p role="status">پیام شما ثبت شد. از تماس شما سپاسگزاریم.</p>
         )}
         {result === 'error' && (
            <p role="alert">ارسال پیام انجام نشد. لطفاً دوباره تلاش کنید.</p>
         )}
      </form>
   )
}
