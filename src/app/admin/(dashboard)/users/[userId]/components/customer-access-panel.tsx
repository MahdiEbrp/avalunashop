'use client'

import { Button } from '@/components/admin/ui/button'
import { Card, CardContent } from '@/components/admin/ui/card'
import { StatusBadge } from '@/components/admin/ui/status-badge'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

import { AccessPanel } from './access-panel'
import { SecurityPanel } from './security-panel'

/**
 * The access tab for an account with no panel role.
 *
 * This used to render nothing at all: the page only mounted the role form
 * when the account already held a role, so a pure customer's «دسترسی» tab
 * was a blank page that looked broken. A customer has no panel access to
 * edit, but the tab still has real questions to answer — is the account
 * active, how can this person sign in, and where do I change that — so it
 * answers those, and the role form below it (rendered by the page) is how
 * a customer becomes staff.
 */
export function CustomerAccessPanel({
   userId,
   isCustomer,
   isActive,
   isBanned,
   username,
   hasPassword,
   email,
   isEmailVerified,
   phone,
   isPhoneVerified,
}: Readonly<{
   userId: string
   isCustomer: boolean
   isActive: boolean
   isBanned: boolean
   username: string | null
   /** Presence only — the hash itself never leaves the server. */
   hasPassword: boolean
   email: string | null
   isEmailVerified: boolean
   phone: string | null
   isPhoneVerified: boolean
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)

   const status = statusFor(t, isCustomer, isActive, isBanned)
   const methods = [
      {
         label: t('loginUsernamePassword'),
         detail: username,
         state: usernameState(t, username, hasPassword),
      },
      {
         label: t('loginEmailOtp'),
         detail: email,
         state: otpState(t, email, isEmailVerified),
      },
      {
         label: t('loginPhoneOtp'),
         detail: phone,
         state: otpState(t, phone, isPhoneVerified),
      },
   ]

   return (
      <div className="space-y-5">
         <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
               <h2 className="text-sm font-semibold">
                  {t('customerAccessTitle')}
               </h2>
               <StatusBadge status={status.tone}>{status.label}</StatusBadge>
            </div>
            <p className="text-sm text-muted-foreground">
               {isCustomer ? t('customerAccessDesc') : t('noAccessDesc')}
            </p>
            <p className="text-xs text-muted-foreground">
               {t('accessNoRoles')}
            </p>
         </div>

         <div className="space-y-2">
            <h3 className="text-sm font-semibold">
               {t('customerLoginMethods')}
            </h3>
            <ul className="divide-y divide-border rounded-xl border border-border">
               {methods.map((method) => (
                  <li
                     key={method.label}
                     className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3 text-sm"
                  >
                     <span className="font-medium">{method.label}</span>
                     {method.detail ? (
                        <span dir="ltr" className="text-muted-foreground">
                           {method.detail}
                        </span>
                     ) : null}
                     <span className="ms-auto">
                        <StatusBadge status={method.state.tone} dot={false}>
                           {method.state.label}
                        </StatusBadge>
                     </span>
                  </li>
               ))}
            </ul>
         </div>

         <div className="space-y-2">
            <h3 className="text-sm font-semibold">
               {t('customerAccessActions')}
            </h3>
            <div className="flex flex-wrap gap-2">
               <Button asChild size="sm" variant="outline">
                  <Link href={`/admin/users/${userId}`}>
                     {t('customerAccessEdit')}
                  </Link>
               </Button>
               <Button asChild size="sm" variant="outline">
                  <Link href={`/admin/users/${userId}?tab=activity`}>
                     {t('customerAccessActivity')}
                  </Link>
               </Button>
            </div>
         </div>
      </div>
   )
}

type Translator = ReturnType<typeof useTranslations<'adminUsers'>>
type Tone = 'success' | 'warning' | 'danger' | 'neutral'

function statusFor(
   t: Translator,
   isCustomer: boolean,
   isActive: boolean,
   isBanned: boolean
): { tone: Tone; label: string } {
   if (isBanned) return { tone: 'danger', label: t('customerAccessBanned') }
   if (!isCustomer) {
      return { tone: 'neutral', label: t('customerAccessNotCustomer') }
   }
   if (!isActive) {
      return { tone: 'warning', label: t('customerAccessInactive') }
   }
   return { tone: 'success', label: t('customerAccessActive') }
}

function usernameState(
   t: Translator,
   username: string | null,
   hasPassword: boolean
): { tone: Tone; label: string } {
   if (username && hasPassword) {
      return { tone: 'success', label: t('loginReady') }
   }
   if (username) return { tone: 'warning', label: t('loginNoPassword') }
   return { tone: 'neutral', label: t('loginNoUsername') }
}

function otpState(
   t: Translator,
   contact: string | null,
   verified: boolean
): { tone: Tone; label: string } {
   if (!contact) return { tone: 'neutral', label: t('loginMissing') }
   if (verified) return { tone: 'success', label: t('loginReady') }
   return { tone: 'warning', label: t('unverifiedBadge') }
}

/**
 * The whole access tab for a non-staff account: the customer's own access,
 * then the staff role form — granting a first role is how a customer
 * becomes staff, and the route already supports that promotion.
 */
export function CustomerAccessTab(
   props: Readonly<
      React.ComponentProps<typeof CustomerAccessPanel> & {
         actorRoleIds: string[]
         isSelf: boolean
      }
   >
) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const { actorRoleIds, isSelf, ...customer } = props
   return (
      <>
         <Card className="p-4">
            <CardContent>
               <CustomerAccessPanel {...customer} />
            </CardContent>
         </Card>
         <Card className="p-4">
            <CardContent className="space-y-3">
               <div className="space-y-1">
                  <h2 className="text-sm font-semibold">
                     {t('grantPanelRoleTitle')}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                     {t('grantPanelRoleDesc')}
                  </p>
               </div>
               <AccessPanel
                  userId={customer.userId}
                  initialRoleIds={[]}
                  actorRoleIds={actorRoleIds}
                  isSelf={isSelf}
               />
            </CardContent>
         </Card>
      </>
   )
}

/**
 * Access + security tab bodies, kept out of the page component.
 *
 * Every combination renders something: staff get the role form, a customer
 * gets their own access plus the grant form, and ?tab=security on someone
 * else's file explains itself instead of landing on a blank page (the tab
 * is hidden there, but the URL is typeable).
 */
export function AccessSecurityTabs(
   props: Readonly<
      React.ComponentProps<typeof CustomerAccessTab> & {
         tab: string
         isAdministrator: boolean
         initialRoleIds: string[]
      }
   >
) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminUsers)
   const { tab, isAdministrator, initialRoleIds, ...customer } = props

   if (tab === 'access' && isAdministrator) {
      return (
         <Card className="p-4">
            <CardContent>
               <AccessPanel
                  userId={customer.userId}
                  initialRoleIds={initialRoleIds}
                  actorRoleIds={customer.actorRoleIds}
                  isSelf={customer.isSelf}
               />
            </CardContent>
         </Card>
      )
   }
   if (tab === 'access') return <CustomerAccessTab {...customer} />
   if (tab === 'security' && customer.isSelf) {
      return <SecurityPanel userId={customer.userId} />
   }
   if (tab === 'security') {
      return (
         <Card className="p-4">
            <CardContent>
               <p className="p-6 text-center text-sm text-muted-foreground">
                  {t('securityOtherNotice')}
               </p>
            </CardContent>
         </Card>
      )
   }
   return null
}
