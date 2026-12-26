'use client'

import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { ControlInput } from '@/components/ui/control-input'
import {
   ROLE_RANK,
   SYSTEM_ROLE_IDS,
   canAssignRoles,
   isSensitiveRole,
} from '@/lib/permissions'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { LockIcon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import * as React from 'react'
import { toast } from 'react-hot-toast'

const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const SELF_ROLE_CHANGE_2 = 'SELF_ROLE_CHANGE' as const
const PRIMARY_OWNER_IMMUTABLE_2 = 'PRIMARY_OWNER_IMMUTABLE' as const
const OWNER_ONLY_2 = 'OWNER_ONLY' as const
const RANK_TOO_HIGH_2 = 'RANK_TOO_HIGH' as const
const REAUTH_PASSWORD_REQUIRED_2 = 'REAUTH_PASSWORD_REQUIRED' as const
const REAUTH_FAILED_2 = 'REAUTH_FAILED' as const
const ROLES_UNCHANGED_2 = 'ROLES_UNCHANGED' as const
const INVALID_ROLES_2 = 'INVALID_ROLES' as const

/**
 * The access tab: which roles an administrator holds.
 *
 * Three pieces of context the operator needs before pressing save, and all
 * three are on screen at once rather than discovered afterwards:
 *
 * - **What each role grants**, read from a preview of the matrix. Ticking
 *   «انبار» and finding out later that it cannot see orders is the kind of
 *   surprise that produces a support ticket instead of a fix.
 * - **The rank ceiling.** A role at or above the operator's own rank is
 *   disabled, not silently refused on save. The route still refuses it — the UI
 *   is not the check — but an enabled checkbox that always fails is a lie.
 * - **The password.** Changing access is the one action here that can widen
 *   someone's reach, so it re-authenticates. A stolen session can rename a user;
 *   it must not be able to grant `owner`.
 */
const ROLE_LABELS = {
   owner: 'role_owner',
   admin: 'role_admin',
   seller: 'role_seller',
   sales: 'role_sales',
   catalog: 'role_catalog',
   warehouse: 'role_warehouse',
   support: 'role_support',
} as const

type SystemRole = keyof typeof ROLE_LABELS

/** The sections each role can reach, for the preview under its checkbox. */
const ROLE_SECTIONS = {
   owner: 'accessSectionsOwner',
   admin: 'accessSectionsAdmin',
   seller: 'accessSectionsSeller',
   sales: 'accessSectionsSales',
   catalog: 'accessSectionsCatalog',
   warehouse: 'accessSectionsWarehouse',
   support: 'accessSectionsSupport',
} as const

type Translator = ReturnType<typeof useTranslations<'adminUsers'>>

export function AccessPanel({
   userId,
   initialRoleIds,
   actorRoleIds,
   isSelf,
}: Readonly<{
   userId: string
   initialRoleIds: string[]
   /** The viewer's own roles, for the rank ceiling. */
   actorRoleIds: string[]
   /** True when the file belongs to the viewer; the route refuses either way. */
   isSelf: boolean
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const router = useRouter()
   const [selected, setSelected] = React.useState<string[]>(initialRoleIds)
   const [password, setPassword] = React.useState('')
   const [error, setError] = React.useState<string | null>(null)
   const [pending, setPending] = React.useState(false)

   /* `actorRoleIds` comes from the database and may name a role the matrix no
      longer knows — a half-applied migration, or a row left behind by an older
      release. Such an id grants nothing, so it must not raise the ceiling;
      `Math.max(0, NaN)` is `NaN`, and every `rank > NaN` is false, which would
      silently allow everything. */
   const actorRank = Math.max(
      0,
      ...actorRoleIds.map((id) => ROLE_RANK[id] ?? 0)
   )

   const toggle = (roleId: string) => {
      setSelected((current) =>
         current.includes(roleId)
            ? current.filter((entry) => entry !== roleId)
            : [...current, roleId]
      )
      setError(null)
   }

   const submit = async (event: { preventDefault: () => void }) => {
      event.preventDefault()
      setPending(true)
      try {
         const formatApiAdminUsersEncodeUricomponentUserIdRole = () => {
            const formatted =
               `/api/admin/users/${encodeURIComponent(userId)}/roles` as const
            return formatted
         }
         const response = await fetch(
            formatApiAdminUsersEncodeUricomponentUserIdRole(),
            {
               method: HTTP_PATCH_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               body: JSON.stringify({ roleIds: selected, password }),
            }
         )

         if (!response.ok) {
            const payload = (await response.json().catch(() => ({}))) as {
               message?: string
            }
            setError(messageFor(t, payload.message ?? ''))
            return
         }

         toast.success(t('accessSaved'))
         setPassword('')
         router.refresh()
      } catch {
         setError(t('accessFailed'))
      } finally {
         setPending(false)
      }
   }

   return (
      <form className="space-y-4" onSubmit={(event) => void submit(event)}>
         <fieldset className="space-y-2">
            <legend className="text-sm font-semibold">
               {t('accessRolesTitle')}
            </legend>
            {actorRoleIds.includes('seller') ? (
               <p className="rounded-lg bg-secondary/50 p-3 text-xs text-muted-foreground">
                  {t('accessSellerHint')}
               </p>
            ) : null}
            {SYSTEM_ROLE_IDS.map((roleId) => {
               /* Total by construction: `SYSTEM_ROLE_IDS` is the key set of
                  `ROLE_MATRIX`, and `ROLE_RANK` carries the same five ids. */
               const rank = ROLE_RANK[roleId]
               /* Strictly above: an owner must be able to hand `owner` to
                  another account, and an `admin` must not be able to mint an
                  `admin`. Equality is allowed by the route and by this
                  checkbox; both say the same thing. */
               const tooHigh = rank > actorRank
               /* Sensitive site roles are locked for a seller/admin: visible
                  with the reason, never silently grantable. The route
                  re-checks with the same helper. */
               const locked = !canAssignRoles(actorRoleIds, [roleId])
               const checked = selected.includes(roleId)

               return (
                  <label
                     key={roleId}
                     className={cn(
                        'flex items-start gap-3 rounded-xl bg-muted/50 p-3 transition-colors',
                        checked && 'bg-accent',
                        locked && 'opacity-60'
                     )}
                  >
                     <ControlInput
                        type="checkbox"
                        className="mt-1"
                        checked={checked}
                        disabled={tooHigh || locked || pending}
                        onChange={() => {
                           toggle(roleId)
                        }}
                     />
                     <span className="min-w-0">
                        <span className="block text-sm font-medium">
                           {/* The list is `SYSTEM_ROLE_IDS`, so every id here is
                               in `ROLE_LABELS` by construction; a guard would
                               be a branch the type system already closes. */}
                           {t(ROLE_LABELS[roleId as SystemRole])}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                           {t(ROLE_SECTIONS[roleId as SystemRole])}
                        </span>
                        {locked && isSensitiveRole(roleId) ? (
                           <span className="mt-1 flex items-center gap-1 text-xs text-tone-warning">
                              <LockIcon className="size-3" aria-hidden />
                              {t('accessSensitiveLocked')}
                           </span>
                        ) : null}
                        {!locked && tooHigh ? (
                           <span className="mt-1 block text-xs text-tone-warning">
                              {t('accessRankTooHigh')}
                           </span>
                        ) : null}
                     </span>
                  </label>
               )
            })}
         </fieldset>

         <label className="block space-y-1 text-sm">
            <span>{t('accessPasswordLabel')}</span>
            <Input
               type="password"
               value={password}
               autoComplete="current-password"
               onChange={(event) => {
                  setPassword(event.target.value)
                  setError(null)
               }}
            />
            <span className="block text-xs text-muted-foreground">
               {t('accessPasswordHint')}
            </span>
         </label>

         {error ? <p className="text-xs text-destructive">{error}</p> : null}

         <Button type="submit" size="sm" disabled={pending || isSelf}>
            {t('accessSave')}
         </Button>
         {isSelf ? (
            <p className="text-xs text-muted-foreground">
               {t('accessSelfNotice')}
            </p>
         ) : null}
      </form>
   )
}

/** Every refusal the route can answer, in the operator's own words. */
function messageFor(t: Translator, message: string): string {
   switch (message) {
      case SELF_ROLE_CHANGE_2: {
         return t('accessSelfNotice')
      }
      case PRIMARY_OWNER_IMMUTABLE_2: {
         return t('accessPrimaryOwner')
      }
      case OWNER_ONLY_2: {
         return t('accessOwnerOnly')
      }
      case RANK_TOO_HIGH_2: {
         return t('accessRankTooHigh')
      }
      case REAUTH_PASSWORD_REQUIRED_2: {
         return t('accessNoPassword')
      }
      case REAUTH_FAILED_2: {
         return t('accessPasswordWrong')
      }
      case ROLES_UNCHANGED_2: {
         return t('accessUnchanged')
      }
      case INVALID_ROLES_2: {
         return t('accessInvalid')
      }
      default: {
         return t('accessFailed')
      }
   }
}
