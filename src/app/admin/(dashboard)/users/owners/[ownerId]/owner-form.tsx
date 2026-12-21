'use client'

import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const SAVE_FAILED = 'save failed' as const
const ADMIN_USERS = '/admin/users' as const
const GENERIC_ERROR = 'genericError' as const
const HTTP_POST_METHOD = 'POST' as const
const SEND_FAILED = 'send failed' as const
const SAVE_CHANGES = 'saveChanges' as const

export function OwnerForm({
   owner,
}: Readonly<{
   owner: {
      id: string
      name: string | null
      /* Nullable on `User`; an administrator always has one in practice (the
         install wizard requires it), but the column does not, and widening the
         prop is cheaper than a non-null assertion that could render "null". */
      email: string | null
      phone: string | null
   }
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const common = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()
   const [name, setName] = useState(owner.name ?? '')
   const [email, setEmail] = useState(owner.email ?? '')
   const [phone, setPhone] = useState(owner.phone ?? '')
   const [busy, setBusy] = useState(false)
   async function save(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault()
      setBusy(true)
      try {
         const formatApiAdminOwnersOwnerId = () => {
            const formatted = `/api/admin/owners/${owner.id}` as const
            return formatted
         }
         const response = await fetch(formatApiAdminOwnersOwnerId(), {
            method: HTTP_PATCH_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               name: name.trim() || null,
               email: email.trim(),
               phone: phone.trim() || null,
            }),
         })
         if (!response.ok) throw new Error(SAVE_FAILED)
         toast.success(t('ownerSaved'))
         router.push(ADMIN_USERS)
         router.refresh()
      } catch {
         toast.error(common(GENERIC_ERROR))
      } finally {
         setBusy(false)
      }
   }
   async function send() {
      setBusy(true)
      try {
         const formatApiAdminOwnersOwnerIdResetPassword = () => {
            const formatted =
               `/api/admin/owners/${owner.id}/reset-password` as const
            return formatted
         }
         const response = await fetch(
            formatApiAdminOwnersOwnerIdResetPassword(),
            { method: HTTP_POST_METHOD }
         )
         if (!response.ok) throw new Error(SEND_FAILED)
         toast.success(t('resetSent'))
      } catch {
         toast.error(t('resetFailed'))
      } finally {
         setBusy(false)
      }
   }
   return (
      <section className="space-y-4 rounded-xl border bg-card p-5">
         <p className="text-sm text-muted-foreground">
            {t('ownerSecurityNotice', { email: owner.email ?? '' })}
         </p>
         <form
            className="grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
               void save(event)
            }}
         >
            <label className="space-y-1 text-sm">
               <span>{t('fullNameLabel')}</span>
               <Input
                  value={name}
                  maxLength={120}
                  onChange={(event) => {
                     setName(event.target.value)
                  }}
               />
            </label>
            <label className="space-y-1 text-sm">
               <span>{t('colEmail')}</span>
               <Input
                  type="email"
                  required
                  maxLength={200}
                  value={email}
                  onChange={(event) => {
                     setEmail(event.target.value)
                  }}
               />
            </label>
            <label className="space-y-1 text-sm">
               <span>{t('colPhone')}</span>
               <Input
                  value={phone}
                  maxLength={32}
                  onChange={(event) => {
                     setPhone(event.target.value)
                  }}
               />
            </label>
            <div className="flex gap-2 sm:col-span-2">
               <Button type="submit" disabled={busy}>
                  {common(SAVE_CHANGES)}
               </Button>
               <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                     void send()
                  }}
               >
                  {t('resetSend')}
               </Button>
            </div>
         </form>
      </section>
   )
}
