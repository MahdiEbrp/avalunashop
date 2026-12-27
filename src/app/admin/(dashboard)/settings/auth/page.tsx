import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { AuthPolicyForm } from '../components/auth-policy-form'

const CONTRACT_SETTINGS = 'settings' as const
const WRITE_ACCESS = 'write' as const

export const dynamic = 'force-dynamic'

export default async function AuthSettingsPage() {
   const actor = await requireAdminPagePermission(
      CONTRACT_SETTINGS,
      WRITE_ACCESS
   )
   const roles = actor.roles
   const t = await getTranslations(MESSAGE_NAMESPACE.adminSettings)
   return (
      <SettingsLayout currentPath="/admin/settings/auth" roles={roles}>
         <div className="space-y-5 py-5">
            <AdminPageHeader
               title={t('authTitle')}
               description={t('authDescription')}
            />
            <AuthPolicyForm />
         </div>
      </SettingsLayout>
   )
}
