'use client'
import { Button } from '@/components/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { useEffect, useState } from 'react'

const labels = {
   loginEnabled: 'ورود مشتری',
   signupEnabled: 'ثبت‌نام مشتری جدید',
   emailLoginEnabled: 'ورود با ایمیل',
   phoneLoginEnabled: 'ورود با موبایل',
}
export function AuthPolicyForm() {
   const [policy, setPolicy] = useState({
      loginEnabled: true,
      signupEnabled: true,
      emailLoginEnabled: true,
      phoneLoginEnabled: true,
      authBlockedMessage: '',
   })
   const [ready, setReady] = useState(false)
   const [message, setMessage] = useState('')
   useEffect(() => {
      const controller = new AbortController()
      fetch('/api/admin/settings', { signal: controller.signal })
         .then(async (response) => {
            if (!response.ok) throw new Error('خواندن تنظیمات ناموفق بود')
            const data = await response.json()
            setPolicy({
               loginEnabled: data.loginEnabled,
               signupEnabled: data.signupEnabled,
               emailLoginEnabled: data.emailLoginEnabled,
               phoneLoginEnabled: data.phoneLoginEnabled,
               authBlockedMessage: data.authBlockedMessage,
            })
            setReady(true)
         })
         .catch(() => {
            if (!controller.signal.aborted)
               setMessage('خواندن تنظیمات ناموفق بود')
         })
      return () => {
         controller.abort()
      }
   }, [])
   return (
      <form
         className="space-y-4 rounded-xl border p-4"
         onSubmit={(event) => {
            void (async () => {
               event.preventDefault()
               setReady(false)
               try {
                  const response = await fetch('/api/admin/settings', {
                     method: 'PUT',
                     headers: { 'content-type': 'application/json' },
                     body: JSON.stringify(policy),
                  })
                  setMessage(
                     response.ok ? 'تنظیمات ذخیره شد' : 'ذخیره ناموفق بود'
                  )
               } catch {
                  setMessage('ارتباط ناموفق بود')
               } finally {
                  setReady(true)
               }
            })()
         }}
      >
         <h2 className="font-bold">سیاست ورود و ثبت‌نام</h2>
         <p className="text-sm text-muted-foreground">
            این محدودیت‌ها شامل ورود مستقل مدیر نمی‌شوند.
         </p>
         {Object.entries(labels).map(([key, label]) => (
            <label className="flex gap-2" key={key}>
               <ControlInput
                  type="checkbox"
                  disabled={!ready}
                  checked={policy[key as keyof typeof labels]}
                  onChange={(event) => {
                     setPolicy({ ...policy, [key]: event.target.checked })
                  }}
               />
               {label}
            </label>
         ))}
         <label className="grid gap-2">
            پیام غیرفعال بودن
            <ControlInput
               className="min-w-0 w-full rounded-lg border bg-background p-2"
               required
               maxLength={500}
               disabled={!ready}
               value={policy.authBlockedMessage}
               onChange={(event) => {
                  setPolicy({
                     ...policy,
                     authBlockedMessage: event.target.value,
                  })
               }}
            />
         </label>
         <Button disabled={!ready}>ذخیره سیاست ورود</Button>
         {message ? <p role="status">{message}</p> : null}
      </form>
   )
}
