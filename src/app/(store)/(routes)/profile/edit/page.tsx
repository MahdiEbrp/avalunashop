'use client'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Loader } from '@/components/ui/loader'
import { useAuthPolicy } from '@/hooks/use-auth-policy'
import { useAuthenticated } from '@/hooks/useAuthentication'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { z } from 'zod'

import { UserCombobox } from '../components/switcher'
import { UserForm } from './components/user-form'
import { UsernamePasswordForm } from './components/username-password-form'

const LOADING = 'loading' as const
const API_PROFILE = '/api/profile' as const
const PROFILE_READ_FAILED_2 = 'PROFILE_READ_FAILED' as const
const READY = 'ready' as const
const PROFILE_READ_UNABLE_TO_LOAD_PROFILE =
   '[PROFILE_READ] unable to load profile' as const
const ERROR = 'error' as const
const RETRY = 'retry' as const

const profileSchema = z.object({
   name: z.string().nullable(),
   email: z.string().nullable(),
   phone: z.string().nullable(),
   username: z.string().nullable().optional(),
   hasCustomerPassword: z.boolean().optional(),
})
type ProfileData = z.infer<typeof profileSchema>
type ProfileState =
   | { status: 'loading' }
   | { status: 'error' }
   | { status: 'ready'; user: ProfileData }

export default function UserPage() {
   const { authenticated } = useAuthenticated()
   // Remount on the observed session transition: old account data must not linger.
   return (
      <ProfileEditor
         key={String(authenticated)}
         authenticated={authenticated}
      />
   )
}

function ProfileEditor({
   authenticated,
}: Readonly<{ authenticated: boolean }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const common = useTranslations(MESSAGE_NAMESPACE.common)
   const pathname = usePathname()
   const [state, setState] = useState<ProfileState>({ status: LOADING })
   const [attempt, setAttempt] = useState(0)

   useEffect(() => {
      if (!authenticated) return
      const controller = new AbortController()
      async function load() {
         try {
            const response = await fetch(API_PROFILE, {
               cache: FETCH_CACHE_NO_STORE,
               signal: controller.signal,
            })
            if (!response.ok) throw new Error(PROFILE_READ_FAILED_2)
            const user = profileSchema.parse(await response.json())
            if (!controller.signal.aborted) setState({ status: READY, user })
         } catch {
            if (controller.signal.aborted) return
            console.error(PROFILE_READ_UNABLE_TO_LOAD_PROFILE)
            setState({ status: ERROR })
         }
      }
      void load()
      return () => {
         controller.abort()
      }
   }, [authenticated, attempt])

   let content: React.ReactNode
   if (!authenticated)
      content = <Link href="/login">{t('signInToContinue')}</Link>
   else if (state.status === READY)
      content = (
         <div className="space-y-8">
            <UserForm initialData={state.user} />
            <UsernamePasswordSection
               initialUsername={state.user.username ?? null}
               hasCustomerPassword={state.user.hasCustomerPassword === true}
            />
         </div>
      )
   else if (state.status === ERROR)
      content = (
         <div role="alert" className="space-y-3">
            <p>{t('loadFailed')}</p>
            <Button
               onClick={() => {
                  setState({ status: LOADING })
                  setAttempt((value) => value + 1)
               }}
            >
               {common(RETRY)}
            </Button>
         </div>
      )
   else
      content = (
         <div
            role="status"
            aria-label={t('loadingProfile')}
            className="flex min-h-40 items-center justify-center"
         >
            <Loader />
         </div>
      )

   return (
      <section aria-label={t('switcherEdit')}>
         <UserCombobox initialValue={pathname} />
         <h1 className="mt-4 text-xl font-bold">{t('switcherEdit')}</h1>
         <p className="mt-2 text-sm text-muted-foreground">
            {t('switcherEditDesc')}
         </p>
         <Card variant="muted" className="my-4">
            <CardContent className="py-6">{content}</CardContent>
         </Card>
      </section>
   )
}

/**
 * The username/password section, mounted only once the profile has loaded:
 * the policy fetch must not fire for signed-out or error states. Hidden
 * while the username door is switched off in the panel — offering a
 * credential the shop will not accept at sign-in helps nobody.
 */
function UsernamePasswordSection({
   initialUsername,
   hasCustomerPassword,
}: Readonly<{
   initialUsername: string | null
   hasCustomerPassword: boolean
}>) {
   const { policy } = useAuthPolicy()
   if (!policy || !policy.loginEnabled || !policy.usernameLoginEnabled) {
      return null
   }
   return (
      <UsernamePasswordForm
         initialUsername={initialUsername}
         hasCustomerPassword={hasCustomerPassword}
      />
   )
}
