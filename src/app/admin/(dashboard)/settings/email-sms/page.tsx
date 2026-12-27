import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { EmailSmsForm } from '../components/email-sms-form'

const CONTRACT_SETTINGS = 'settings' as const
const WRITE_ACCESS = 'write' as const

export const dynamic = 'force-dynamic'

export default async function EmailSmsSettingsPage() {
   /* Same live-actor gate as the auth/advanced credential screens; the
      API re-checks owner-only access independently. */
   const actor = await requireAdminPagePermission(
      CONTRACT_SETTINGS,
      WRITE_ACCESS
   )
   const t = await getTranslations(MESSAGE_NAMESPACE.adminEmailSms)
   return (
      <SettingsLayout
         currentPath="/admin/settings/email-sms"
         roles={actor.roles}
      >
         <div className="min-w-0 space-y-5 py-5">
            <AdminPageHeader
               title={t('title')}
               description={t('description')}
            />
            <EmailSmsForm />
         </div>
      </SettingsLayout>
   )
}
