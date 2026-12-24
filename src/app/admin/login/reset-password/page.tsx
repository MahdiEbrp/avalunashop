'use client'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

const API_ADMIN_AUTH_RESET_PASSWORD = '/api/admin/auth/reset-password' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const RESET_FAILED = 'reset failed' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_login_reset_password_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export default function ResetPasswordPage() {
   const [token, setToken] = useState('')
   const initialized = useRef(false)
   const [password, setPassword] = useState('')
   const [confirmation, setConfirmation] = useState('')
   const [busy, setBusy] = useState(false)
   const [message, setMessage] = useState('')
   const [success, setSuccess] = useState(false)
   useEffect(() => {
      if (initialized.current) return
      initialized.current = true
      setToken(globalThis.location.hash.slice(1))
      globalThis.history.replaceState(null, '', globalThis.location.pathname)
   }, [])
   async function submit(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault()
      setMessage('')
      setBusy(true)
      try {
         const response = await fetch(API_ADMIN_AUTH_RESET_PASSWORD, {
            method: HTTP_POST_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ token, password, confirmation }),
         })
         if (!response.ok) throw new Error(RESET_FAILED)
         setSuccess(true)
         setPassword('')
         setConfirmation('')
         setToken('')
      } catch {
         setMessage(runtimeT('setMessageLine38'))
      } finally {
         setBusy(false)
      }
   }
   return (
      <main className="mx-auto max-w-lg space-y-4 p-6" dir="rtl">
         <h1 className="text-xl font-bold">{runtimeT('textLine46')}</h1>
         {success ? (
            <p role="status">{runtimeT('textLine48')}</p>
         ) : (
            <form
               className="space-y-4"
               onSubmit={(event) => {
                  void submit(event)
               }}
            >
               <label htmlFor="password" className="block space-y-1">
                  <span>{runtimeT('textLine57')}</span>
                  <Input
                     required
                     id="password"
                     type="password"
                     autoComplete="new-password"
                     minLength={12}
                     maxLength={128}
                     value={password}
                     onChange={(event) => {
                        setPassword(event.target.value)
                     }}
                  />
               </label>
               <label htmlFor="confirmation" className="block space-y-1">
                  <span>{runtimeT('textLine72')}</span>
                  <Input
                     required
                     id="confirmation"
                     type="password"
                     autoComplete="new-password"
                     minLength={12}
                     maxLength={128}
                     value={confirmation}
                     onChange={(event) => {
                        setConfirmation(event.target.value)
                     }}
                  />
               </label>
               {message && <p role="alert">{message}</p>}
               <Button type="submit" disabled={busy || !token}>
                  {runtimeT('textLine87')}
               </Button>
            </form>
         )}
         <Link className="text-primary underline" href="/admin/login">
            {runtimeT('textLine92')}
         </Link>
      </main>
   )
}
