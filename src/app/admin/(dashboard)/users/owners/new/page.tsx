import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Card, CardContent } from '@/components/admin/ui/card'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { InviteAdminForm } from './invite-form'

const USERS_SECTION = 'users' as const
const WRITE_ACCESS = 'write' as const

export const dynamic = 'force-dynamic'

/**
 * The page that creates an administrator.
 *
 * The operator supplies the password, because the account must work the moment
 * it exists on a deployment whose mail transport may be down. Ten one-time
 * recovery codes come back once, so a forgotten password is a code away rather
 * than a database edit. Leaving the password empty keeps the older shape: a
 * mailed, 30-minute link.
 */
const NewOwnerPage = async () => {
   const actor = await requireAdminPagePermission(USERS_SECTION, WRITE_ACCESS)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminUsers)

   return (
      <div className="space-y-5 pb-12">
         <AdminPageHeader
            title={t('inviteTitle')}
            description={t('inviteDescription')}
            backHref="/admin/users"
            backLabel={t('backToList')}
         />
         <Card className="p-5">
            <CardContent>
               <InviteAdminForm actorRoleIds={actor.roles} />
            </CardContent>
         </Card>
      </div>
   )
}

export default NewOwnerPage
