import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { InvoiceSellerForm } from '../components/invoice-seller-form'

const CONTRACT_SETTINGS = 'settings' as const
const WRITE_ACCESS = 'write' as const

export const dynamic = 'force-dynamic'

export default async function InvoiceSettingsPage() {
   /* Same live-actor gate as the email/SMS credential screen; the API
      re-checks owner-only access independently. */
   const actor = await requireAdminPagePermission(
      CONTRACT_SETTINGS,
      WRITE_ACCESS
   )
   const t = await getTranslations(MESSAGE_NAMESPACE.invoice)
   return (
      <SettingsLayout currentPath="/admin/settings/invoice" roles={actor.roles}>
         <div className="min-w-0 space-y-5 py-5">
            <AdminPageHeader
               title={t('settingsTitle')}
               description={t('settingsDescription')}
            />
            <InvoiceSellerForm />
         </div>
      </SettingsLayout>
   )
}
