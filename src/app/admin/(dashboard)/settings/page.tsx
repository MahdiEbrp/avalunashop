import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { AdminStats } from '@/components/admin/shared/stats'
import { rolesOf } from '@/lib/admin-scope'
import { listSettings } from '@/lib/app-secrets'
import { hasPermission, isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import {
   ArrowLeft,
   CreditCard,
   KeyRound,
   Receipt,
   SlidersHorizontal,
} from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import Link from 'next/link'

import { AuthPolicyForm } from './components/auth-policy-form'
import { SettingsTable } from './components/settings-table'

export const dynamic = 'force-dynamic'

/**
 * The settings screen, shaped like the users screen: a header, a row of counts,
 * then one table of every setting with a per-row menu.
 *
 * The counts are not decoration — they are the only way to tell, at a glance,
 * that a secret is still sitting on an environment variable and has never been
 * saved here. That is the migration the key manager exists to make visible.
 */
export default async function SettingsPage() {
   const [t, commonT, requestHeaders, settings, taxRates, gateways] =
      await Promise.all([
         getTranslations('adminSettings'),
         getTranslations('common'),
         headers(),
         listSettings(),
         prisma.taxRate.count({ where: { isActive: true } }).catch(() => 0),
         prisma.paymentProvider.count().catch(() => 0),
      ])

   const currentAdmin = requestHeaders.get('x-user-id')
   const viewerRoles = currentAdmin ? await rolesOf(currentAdmin) : []
   /* The menu is built from what *this* reader may do, exactly as on the users
      screen. The route re-checks; this only decides what to draw. */
   const canManage =
      hasPermission(viewerRoles, 'settings', 'write') ||
      isPrimaryAdministrator(viewerRoles)

   const nf = new Intl.NumberFormat('fa-IR')
   const secrets = settings.filter((row) => row.kind === 'secret')
   const onEnv = secrets.filter((row) => row.source === 'environment').length
   const missing = settings.filter((row) => row.source === 'missing').length

   return (
      <div className="min-w-0 max-w-full space-y-4 py-5 sm:py-6" dir="rtl">
         <AdminPageHeader
            title={t('title')}
            description={t('keysSectionDesc')}
         />

         <AdminStats
            items={[
               {
                  id: 'total',
                  label: t('statsTotal'),
                  value: nf.format(settings.length),
                  icon: SlidersHorizontal,
               },
               {
                  id: 'secrets',
                  label: t('statsSecrets'),
                  value: nf.format(secrets.length),
                  icon: KeyRound,
               },
               {
                  id: 'env',
                  label: t('statsFromEnv'),
                  value: nf.format(onEnv),
                  tone: 'success',
                  icon: Receipt,
               },
               {
                  id: 'missing',
                  label: t('statsMissing'),
                  value: nf.format(missing),
                  tone: 'warning',
                  icon: CreditCard,
               },
            ]}
         />

         {isPrimaryAdministrator(viewerRoles) && (
            <Link
               href="/admin/settings/category-menu"
               className="block rounded-xl border bg-card p-5 font-medium hover:bg-muted/40"
            >
               {t('categoryMenu')}
            </Link>
         )}
         {canManage && (
            <Link
               href="/admin/settings/shortcuts"
               className="block rounded-xl border bg-card p-5 font-medium hover:bg-muted/40"
            >
               {t('categoryShortcuts')}
            </Link>
         )}

         {/* The two editors that used to sit on this page are their own
             screens; a count is what makes the link worth clicking. */}
         <nav
            aria-label={t('relatedSectionsAria')}
            className="grid gap-4 sm:grid-cols-2"
         >
            <Link
               href="/admin/tax"
               className="group flex items-start gap-3 rounded-xl border bg-card p-5 transition-colors hover:bg-muted/40"
            >
               <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                  <Receipt className="size-5" aria-hidden />
               </span>
               <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                     {t('taxCardTitle')}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                     {t('taxCardCount', { count: taxRates })}
                  </span>
               </span>
               <ArrowLeft
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-1"
                  aria-hidden
               />
            </Link>

            <Link
               href="/admin/gateways"
               className="group flex items-start gap-3 rounded-xl border bg-card p-5 transition-colors hover:bg-muted/40"
            >
               <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                  <CreditCard className="size-5" aria-hidden />
               </span>
               <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">
                     {t('gatewayCardTitle')}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">
                     {t('gatewayCardCount', {
                        active: gateways,
                        total: gateways,
                     })}
                  </span>
               </span>
               <ArrowLeft
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:-translate-x-1"
                  aria-hidden
               />
            </Link>
         </nav>

         {/* The currency line stays: it is the one setting the database does not
             store, so it has no row to edit and is shown read-only instead. */}
         <section className="space-y-2 rounded-xl border p-5">
            <h2 className="text-lg font-semibold">
               {t('currencySectionTitle')}
            </h2>
            <p className="text-sm text-muted-foreground">
               {t('currencySectionDesc')}
            </p>
            <label className="block max-w-sm space-y-2 pt-1 text-sm">
               <span>{t('currencyLabel')}</span>
               <input
                  className="w-full rounded-lg border bg-background px-3 py-2.5 text-sm outline-none transition focus:border-primary"
                  value={t('currencyIrt')}
                  readOnly
                  disabled
               />
            </label>
            <p className="text-xs text-muted-foreground">
               {t('currencyNotice')}
            </p>
         </section>

         {canManage ? (
            <>
               <AuthPolicyForm />
               <SettingsTable initial={settings} />
            </>
         ) : (
            <p className="rounded-lg border p-4 text-sm">
               {commonT('genericError')}
            </p>
         )}
      </div>
   )
}
