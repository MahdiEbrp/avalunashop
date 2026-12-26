import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Card, CardContent } from '@/components/admin/ui/card'
import prisma from '@/lib/prisma'
import { requireAdminPageActor } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { SecurityPanel } from '../users/[userId]/components/security-panel'

export const dynamic = 'force-dynamic'

/**
 * «حساب من» — your own account, reachable from the account menu.
 *
 * Changing your password used to live only on the security tab of your own
 * user file, which nobody finds. This page puts it one tap from the avatar:
 * current password + new password, no e-mail involved. The route behind the
 * panel verifies the current secret and revokes every other session.
 */
export default async function AccountPage() {
   const actor = await requireAdminPageActor()
   const t = await getTranslations(MESSAGE_NAMESPACE.adminUsers)
   const user = await prisma.user.findUnique({
      where: { id: actor.id },
      select: {
         name: true,
         email: true,
         phone: true,
         roles: { select: { role: { select: { labelKey: true } } } },
      },
   })

   return (
      <div className="space-y-5 pb-12">
         <AdminPageHeader
            title={t('myAccount')}
            description={t('myAccountDescription')}
         />
         <Card className="p-4">
            <CardContent className="space-y-1 text-sm">
               <p className="font-semibold">{user?.name ?? '—'}</p>
               <p className="text-muted-foreground" dir="ltr">
                  {user?.email ?? user?.phone ?? ''}
               </p>
               <p className="text-muted-foreground">
                  {user?.roles
                     .map((entry) =>
                        t(
                           entry.role.labelKey.replace(
                              'adminUsers.',
                              ''
                           ) as never
                        )
                     )
                     .join(' · ')}
               </p>
            </CardContent>
         </Card>
         <SecurityPanel userId={actor.id} />
      </div>
   )
}
