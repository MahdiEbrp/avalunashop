import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { Card, CardContent } from '@/components/admin/ui/card'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { NewCustomerWizard } from './wizard'

const USERS_SECTION = 'users' as const
const WRITE_ACCESS = 'write' as const

export const dynamic = 'force-dynamic'

/**
 * The customer creation page.
 *
 * The permission check happens in the route that receives the POST, not here:
 * a page rendered for an operator who cannot write would be a form that fails
 * at the last step. The list page already hides the entry point, so reaching
 * this URL by hand is the only way to see it, and the first submit refuses.
 */
const NewUserPage = async () => {
   await requireAdminPagePermission(USERS_SECTION, WRITE_ACCESS)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminUsers)

   return (
      <div className="space-y-5 pb-12">
         <AdminPageHeader
            title={t('createTitle')}
            description={t('createDescription')}
            backHref="/admin/users"
            backLabel={t('backToList')}
         />
         <Card className="p-5">
            <CardContent>
               <NewCustomerWizard />
            </CardContent>
         </Card>
      </div>
   )
}

export default NewUserPage
