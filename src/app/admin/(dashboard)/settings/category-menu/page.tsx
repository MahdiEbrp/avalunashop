import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { readCategoryMenuSettings } from '@/lib/category-menu-settings'
import { buildCategoryPaths } from '@/lib/category-tree'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor } from '@/lib/require-permission'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { CategoryMenuForm } from './menu-form'

const INTERNAL_HTTPS_INTERNAL_ADMIN_SETTINGS_CATEGORY_MENU_URL =
   'https://internal/admin/settings/category-menu' as const
const SORT_ASCENDING = 'asc' as const
const MAX_CATEGORY_MENU_COUNT = 500

export const dynamic = 'force-dynamic'

export default async function CategoryMenuPage() {
   const actor = await adminActor(
      new Request(INTERNAL_HTTPS_INTERNAL_ADMIN_SETTINGS_CATEGORY_MENU_URL, {
         headers: await headers(),
      })
   )
   if (!actor || !isPrimaryAdministrator(actor.roles)) notFound()
   const t = await getTranslations(MESSAGE_NAMESPACE.adminCategoryMenu)
   const [categories, settings] = await Promise.all([
      prisma.category.findMany({
         select: { id: true, title: true, parentId: true, sortOrder: true },
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { title: SORT_ASCENDING },
            { id: SORT_ASCENDING },
         ],
      }),
      readCategoryMenuSettings(),
   ])
   const paths = buildCategoryPaths(categories)
   return (
      <SettingsLayout
         currentPath="/admin/settings/category-menu"
         roles={actor.roles}
      >
         <div dir="rtl" className="space-y-6 py-5">
            <AdminPageHeader
               title={t('title')}
               description={t('description')}
            />
            {categories.length > MAX_CATEGORY_MENU_COUNT ? (
               <p role="alert">{t('limit')}</p>
            ) : (
               <CategoryMenuForm
                  categories={categories.map((row) => ({
                     ...row,
                     title: paths.get(row.id) ?? row.title,
                  }))}
                  initialSettings={settings}
               />
            )}
         </div>
      </SettingsLayout>
   )
}
