import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { rolesOf } from '@/lib/admin-scope'
import { hasPermission, isPrimaryAdministrator } from '@/lib/permissions'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { AuthPolicyForm } from '../components/auth-policy-form'

export const dynamic = 'force-dynamic'

export default async function AuthSettingsPage() {
   const [t, requestHeaders] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminSettings),
      headers(),
   ])
   const id = requestHeaders.get('x-user-id')
   const roles = id ? await rolesOf(id) : []
   if (
      !hasPermission(roles, 'settings', 'write') &&
      !isPrimaryAdministrator(roles)
   )
      notFound()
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
