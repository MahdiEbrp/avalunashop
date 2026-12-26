'use client'
import { Button } from '@/components/ui/button'
import { ControlInput } from '@/components/ui/control-input'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useEffect, useState } from 'react'

const API_ADMIN_SETTINGS = '/api/admin/settings' as const
const HTTP_PUT_METHOD = 'PUT' as const
const JSON_CONTENT_TYPE = 'application/json' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_settings_components_auth_policy_form' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const labels = {
   loginEnabled: runtimeT('loginEnabledLine7'),
   signupEnabled: runtimeT('signupEnabledLine8'),
   emailLoginEnabled: runtimeT('emailLoginEnabledLine9'),
   phoneLoginEnabled: runtimeT('phoneLoginEnabledLine10'),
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
   const [savedPolicy, setSavedPolicy] = useState(policy)
   const [message, setMessage] = useState('')
   const dirty = ready && JSON.stringify(policy) !== JSON.stringify(savedPolicy)

   const settingsT = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   useUnsavedChangesGuard(dirty, settingsT('leaveWithoutSavingConfirm'))
   useEffect(() => {
      const controller = new AbortController()
      fetch(API_ADMIN_SETTINGS, { signal: controller.signal })
         .then(async (response) => {
            if (!response.ok) throw new Error(runtimeT('messageLine26'))
            const data = await response.json()
            const current = {
               loginEnabled: data.loginEnabled,
               signupEnabled: data.signupEnabled,
               emailLoginEnabled: data.emailLoginEnabled,
               phoneLoginEnabled: data.phoneLoginEnabled,
               authBlockedMessage: data.authBlockedMessage,
            }
            setPolicy(current)
            setSavedPolicy(current)
            setReady(true)
         })
         .catch(() => {
            if (!controller.signal.aborted)
               setMessage(runtimeT('messageLine26'))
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
                  const response = await fetch(API_ADMIN_SETTINGS, {
                     method: HTTP_PUT_METHOD,
                     headers: { 'content-type': JSON_CONTENT_TYPE },
                     body: JSON.stringify(policy),
                  })
                  if (response.ok) setSavedPolicy(policy)
                  setMessage(
                     response.ok
                        ? runtimeT('messageLine59')
                        : runtimeT('messageLine59_2')
                  )
               } catch {
                  setMessage(runtimeT('setMessageLine62'))
               } finally {
                  setReady(true)
               }
            })()
         }}
      >
         <h2 className="font-bold">{runtimeT('textLine69')}</h2>
         <p className="text-sm text-muted-foreground">
            {runtimeT('textLine70')}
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
            {runtimeT('textLine86')}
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
         <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
            <Button disabled={!ready || !dirty}>
               {runtimeT('textLine102')}
            </Button>
            {dirty ? (
               <span className="text-xs text-muted-foreground">
                  {runtimeT('unsavedLine103')}
               </span>
            ) : null}
            {message ? <p role="status">{message}</p> : null}
         </div>
      </form>
   )
}
