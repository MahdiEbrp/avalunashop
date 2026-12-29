'use client'
import { AdminWizard } from '@/components/admin/shared/admin-wizard'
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
   usernameLoginEnabled: runtimeT('usernameLoginEnabledLine11'),
}
const descriptions: Partial<Record<keyof typeof labels, string>> = {
   usernameLoginEnabled: runtimeT('usernameLoginEnabledDescriptionLine11'),
}
export function AuthPolicyForm() {
   const [policy, setPolicy] = useState({
      loginEnabled: true,
      signupEnabled: true,
      emailLoginEnabled: true,
      phoneLoginEnabled: true,
      usernameLoginEnabled: true,
      authBlockedMessage: '',
   })
   const [ready, setReady] = useState(false)
   const [savedPolicy, setSavedPolicy] = useState(policy)
   const [message, setMessage] = useState('')
   const dirty = ready && JSON.stringify(policy) !== JSON.stringify(savedPolicy)

   const settingsT = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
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
               usernameLoginEnabled: data.usernameLoginEnabled ?? true,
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
         <AdminWizard
            editMode
            loading={!ready}
            submitDisabled={!dirty}
            submitLabel={runtimeT('textLine102')}
            steps={[
               {
                  id: 'settings',
                  label: wizardT('settings'),
                  /* `required` cannot gate the review step: the input is
                     unmounted there. */
                  validate: () => policy.authBlockedMessage.trim() !== '',
                  hasError: ready && policy.authBlockedMessage.trim() === '',
                  content: (
                     <div className="grid grid-cols-1 gap-4">
                        <div>
                           <h2 className="font-bold">
                              {runtimeT('textLine69')}
                           </h2>
                           <p className="text-sm text-muted-foreground">
                              {runtimeT('textLine70')}
                           </p>
                        </div>
                        {Object.entries(labels).map(([key, label]) => (
                           <label className="flex gap-2" key={key}>
                              <ControlInput
                                 type="checkbox"
                                 disabled={!ready}
                                 checked={policy[key as keyof typeof labels]}
                                 onChange={(event) => {
                                    setPolicy({
                                       ...policy,
                                       [key]: event.target.checked,
                                    })
                                 }}
                              />
                              <span>
                                 {label}
                                 {descriptions[key as keyof typeof labels] ? (
                                    <span className="block text-sm text-muted-foreground">
                                       {
                                          descriptions[
                                             key as keyof typeof labels
                                          ]
                                       }
                                    </span>
                                 ) : null}
                              </span>
                           </label>
                        ))}
                        <label className="grid grid-cols-1 gap-2">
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
                        <dl className="grid grid-cols-1 gap-3 rounded-2xl bg-muted/50 p-4 text-sm sm:grid-cols-2">
                           {Object.entries(labels).map(([key, label]) => (
                              <div key={key}>
                                 <dt className="text-muted-foreground">
                                    {label}
                                 </dt>
                                 <dd className="font-medium">
                                    {policy[key as keyof typeof labels]
                                       ? wizardT('enabled')
                                       : wizardT('disabled')}
                                 </dd>
                              </div>
                           ))}
                           <div className="sm:col-span-2">
                              <dt className="text-muted-foreground">
                                 {runtimeT('textLine86')}
                              </dt>
                              <dd className="font-medium">
                                 {policy.authBlockedMessage ||
                                    wizardT('notSet')}
                              </dd>
                           </div>
                        </dl>
                     </div>
                  ),
               },
            ]}
         />
         <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-lg border bg-background/95 p-3 backdrop-blur">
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
