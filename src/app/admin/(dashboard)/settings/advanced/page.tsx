import { AdminNote } from '@/components/admin/shared/note'
import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { AdminStats } from '@/components/admin/shared/stats'
import { rolesOf } from '@/lib/admin-scope'
import { listSettings } from '@/lib/app-secrets'
import { hasPermission, isPrimaryAdministrator } from '@/lib/permissions'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   CreditCard,
   KeyRound,
   Receipt,
   SlidersHorizontal,
   Wallet,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { SettingsTable } from '../components/settings-table'

const USER_ID_HEADER = 'x-user-id' as const
const CONTRACT_SETTINGS = 'settings' as const
const WRITE_ACCESS = 'write' as const
const CONTRACT_SECRET = 'secret' as const
const CONTRACT_TOTAL = 'total' as const
const CONTRACT_SECRETS = 'secrets' as const
const CONTRACT_ENV = 'env' as const
const CONTRACT_ENVIRONMENT = 'environment' as const
const STATUS_SUCCESS = 'success' as const
const STATUS_MISSING = 'missing' as const
const STATUS_WARNING = 'warning' as const

export const dynamic = 'force-dynamic'

export default async function AdvancedSettingsPage() {
   const [t, requestHeaders] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.adminSettings),
      headers(),
   ])
   const id = requestHeaders.get(USER_ID_HEADER)
   const roles = id ? await rolesOf(id) : []
   if (
      !hasPermission(roles, CONTRACT_SETTINGS, WRITE_ACCESS) &&
      !isPrimaryAdministrator(roles)
   )
      notFound()
   const settings = await listSettings()
   const secrets = settings.filter((row) => row.kind === CONTRACT_SECRET)
   const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
   return (
      <SettingsLayout currentPath="/admin/settings/advanced" roles={roles}>
         <div className="min-w-0 space-y-5 py-5">
            <AdminPageHeader
               title={t('keysSectionTitle')}
               description={t('keysSectionDesc')}
            />
            <AdminNote>{t('sensitiveWarning')}</AdminNote>
            <AdminStats
               items={[
                  {
                     id: CONTRACT_TOTAL,
                     label: t('statsTotal'),
                     value: nf.format(settings.length),
                     icon: SlidersHorizontal,
                  },
                  {
                     id: CONTRACT_SECRETS,
                     label: t('statsSecrets'),
                     value: nf.format(secrets.length),
                     icon: KeyRound,
                  },
                  {
                     id: CONTRACT_ENV,
                     label: t('statsFromEnv'),
                     value: nf.format(
                        secrets.filter(
                           (row) => row.source === CONTRACT_ENVIRONMENT
                        ).length
                     ),
                     tone: STATUS_SUCCESS,
                     icon: Receipt,
                  },
                  {
                     id: STATUS_MISSING,
                     label: t('statsMissing'),
                     value: nf.format(
                        settings.filter((row) => row.source === STATUS_MISSING)
                           .length
                     ),
                     tone: STATUS_WARNING,
                     icon: CreditCard,
                  },
               ]}
            />
            <SettingsTable initial={settings} />
            <section className="space-y-2 rounded-xl border border-border bg-card p-5">
               <h2 className="text-lg font-semibold">
                  {t('currencySectionTitle')}
               </h2>
               <p className="text-sm text-muted-foreground">
                  {t('currencySectionDesc')}
               </p>
               <div className="flex items-center gap-2 text-sm">
                  <Wallet className="size-4" aria-hidden />
                  {t('currencyIrt')}
               </div>
               <p className="text-xs text-muted-foreground">
                  {t('currencyNotice')}
               </p>
            </section>
         </div>
      </SettingsLayout>
   )
}
