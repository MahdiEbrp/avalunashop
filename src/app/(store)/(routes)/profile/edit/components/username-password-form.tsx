'use client'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { validateNewPassword } from '@/lib/password-policy'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
} from '@/lib/runtime-contracts'
import { isValidUsername, normalizeUsername } from '@/lib/username'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const API_AUTH_PASSWORD_CHANGE = '/api/auth/password/change' as const
const LOGIN_USERNAME_PATH = '/login?method=username' as const

interface UsernamePasswordFormProps {
   initialUsername: string | null
   hasCustomerPassword: boolean
}

/**
 * «نام کاربری و رمز عبور» — set or change the customer-door credential.
 *
 * Only changed fields are sent. A password change revokes every customer
 * session (the server cannot spare the current one), so success there sends
 * the customer back to sign in with the new password; a username-only
 * change keeps the session.
 */
export function UsernamePasswordForm({
   initialUsername,
   hasCustomerPassword: initialHasPassword,
}: Readonly<UsernamePasswordFormProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.profile)
   const router = useRouter()
   const [username, setUsername] = useState(initialUsername ?? '')
   const [savedUsername, setSavedUsername] = useState(initialUsername ?? '')
   const [hasPassword, setHasPassword] = useState(initialHasPassword)
   const [currentPassword, setCurrentPassword] = useState('')
   const [newPassword, setNewPassword] = useState('')
   const [confirmPassword, setConfirmPassword] = useState('')
   const [error, setError] = useState<string | null>(null)
   const [loading, setLoading] = useState(false)

   const usernameChanged =
      normalizeUsername(username) !== normalizeUsername(savedUsername)
   const usernameValid = username.trim() === '' || isValidUsername(username)
   const passwordProblem = newPassword
      ? validateNewPassword(newPassword, confirmPassword)
      : null
   const canSubmit =
      !loading &&
      usernameValid &&
      (usernameChanged || newPassword.length > 0) &&
      (!newPassword || passwordProblem === null) &&
      (!newPassword || !hasPassword || currentPassword.length > 0) &&
      /* Setting a password needs a username to sign in with. */
      (!newPassword || normalizeUsername(username) !== '')

   async function onSubmit() {
      setError(null)
      setLoading(true)
      try {
         const response = await fetch(API_AUTH_PASSWORD_CHANGE, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
               ...(usernameChanged
                  ? { username: normalizeUsername(username) }
                  : {}),
               ...(newPassword
                  ? {
                       ...(hasPassword ? { currentPassword } : {}),
                       newPassword,
                       confirmPassword,
                    }
                  : {}),
            }),
            cache: FETCH_CACHE_NO_STORE,
         })
         const body = (await response.json().catch(() => null)) as {
            message?: unknown
            code?: unknown
            username?: unknown
            hasCustomerPassword?: unknown
            sessionsRevoked?: unknown
         } | null

         if (!response.ok) {
            setError(
               typeof body?.message === 'string' &&
                  body.code !== 'NOTHING_TO_CHANGE'
                  ? body.message
                  : t('usernamePasswordFailed')
            )
            return
         }

         if (body?.sessionsRevoked === true) {
            toast.success(t('passwordChangedRelogin'))
            router.push(LOGIN_USERNAME_PATH)
            router.refresh()
            return
         }

         if (typeof body?.username === 'string') {
            setUsername(body.username)
            setSavedUsername(body.username)
         }
         if (typeof body?.hasCustomerPassword === 'boolean') {
            setHasPassword(body.hasCustomerPassword)
         }
         setCurrentPassword('')
         setNewPassword('')
         setConfirmPassword('')
         toast.success(t('usernamePasswordSaved'))
      } catch {
         setError(t('usernamePasswordFailed'))
      } finally {
         setLoading(false)
      }
   }

   return (
      <section aria-label={t('usernamePasswordTitle')} className="space-y-3">
         <div>
            <h2 className="text-base font-bold">
               {t('usernamePasswordTitle')}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
               {t('usernamePasswordDesc')}
            </p>
            {!hasPassword && (
               <p className="mt-1 text-sm text-muted-foreground">
                  {t('noCustomerPasswordHint')}
               </p>
            )}
         </div>
         <div className="grid gap-1">
            <Label variant="subtle" htmlFor="profile-username">
               {t('usernameLabel')}
            </Label>
            <Input
               id="profile-username"
               dir="ltr"
               className="text-start"
               type="text"
               autoCapitalize="none"
               autoComplete="username"
               autoCorrect="off"
               value={username}
               disabled={loading}
               onChange={(event) => {
                  setUsername(event.target.value.trim())
               }}
            />
            <p className="mt-1 text-xs text-muted-foreground">
               {t('usernameHint')}
            </p>
            {!usernameValid && (
               <p className="mt-1 text-sm text-destructive">
                  {t('invalidUsername')}
               </p>
            )}
         </div>
         {hasPassword && (
            <div className="grid gap-1">
               <Label variant="subtle" htmlFor="profile-current-password">
                  {t('currentPasswordLabel')}
               </Label>
               <Input
                  id="profile-current-password"
                  dir="ltr"
                  className="text-start"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  disabled={loading}
                  onChange={(event) => {
                     setCurrentPassword(event.target.value)
                  }}
               />
            </div>
         )}
         <div className="grid gap-1">
            <Label variant="subtle" htmlFor="profile-new-password">
               {t('newPasswordLabel')}
            </Label>
            <Input
               id="profile-new-password"
               dir="ltr"
               className="text-start"
               type="password"
               autoComplete="new-password"
               value={newPassword}
               disabled={loading}
               onChange={(event) => {
                  setNewPassword(event.target.value)
               }}
            />
            <p className="mt-1 text-xs text-muted-foreground">
               {t('passwordHint')}
            </p>
            {passwordProblem === 'too_short' && (
               <p className="mt-1 text-sm text-destructive">
                  {t('passwordTooShort')}
               </p>
            )}
         </div>
         <div className="grid gap-1">
            <Label variant="subtle" htmlFor="profile-confirm-password">
               {t('confirmPasswordLabel')}
            </Label>
            <Input
               id="profile-confirm-password"
               dir="ltr"
               className="text-start"
               type="password"
               autoComplete="new-password"
               value={confirmPassword}
               disabled={loading}
               onChange={(event) => {
                  setConfirmPassword(event.target.value)
               }}
            />
            {passwordProblem === 'mismatch' && confirmPassword.length > 0 && (
               <p className="mt-1 text-sm text-destructive">
                  {t('passwordMismatch')}
               </p>
            )}
         </div>
         {error && (
            <p role="alert" className="text-sm text-destructive">
               {error}
            </p>
         )}
         <Button
            type="button"
            disabled={!canSubmit}
            onClick={() => void onSubmit()}
         >
            {t('setUsernamePassword')}
         </Button>
      </section>
   )
}
