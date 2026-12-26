import { AdminPageHeader } from '@/components/admin/shared/page-header'
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { readCategoryMenuSettings } from '@/lib/category-menu-settings'
import { buildCategoryPaths } from '@/lib/category-tree'
import { readHomeShortcutSettings } from '@/lib/home-shortcut-settings'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor } from '@/lib/require-permission'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { readContentDocument } from '@/lib/storefront-content'
import { getTranslations } from 'next-intl/server'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'

import { ShortcutSettingsForm } from '../shortcuts/shortcut-settings-form'
import { CategoryIconsForm } from './category-icons-form'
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
   const [categories, settings, shortcuts, content] = await Promise.all([
      prisma.category.findMany({
         select: {
            id: true,
            title: true,
            parentId: true,
            sortOrder: true,
            image: true,
            isActive: true,
         },
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { title: SORT_ASCENDING },
            { id: SORT_ASCENDING },
         ],
      }),
      readCategoryMenuSettings(),
      readHomeShortcutSettings(),
      readContentDocument(),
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
               <>
                  <section id="category-menu" className="space-y-3">
                     <h2 className="text-lg font-semibold">
                        {t('menuPlacementTitle')}
                     </h2>
                     <CategoryMenuForm
                        categories={categories.map((row) => ({
                           id: row.id,
                           title: paths.get(row.id) ?? row.title,
                           sortOrder: row.sortOrder,
                        }))}
                        initialSettings={settings}
                     />
                  </section>
                  <section id="home-shortcuts" className="space-y-3">
                     <h2 className="text-lg font-semibold">
                        {t('homeShortcutsTitle')}
                     </h2>
                     <ShortcutSettingsForm
                        categories={categories
                           .filter(
                              (row) => row.parentId === null && row.isActive
                           )
                           .map((row) => ({
                              id: row.id,
                              title: paths.get(row.id) ?? row.title,
                              image: row.image,
                              sortOrder: row.sortOrder,
                           }))}
                        initialSettings={shortcuts}
                     />
                  </section>
                  <CategoryIconsForm
                     initialDocument={content}
                     categories={categories.map((row) => ({
                        id: row.id,
                        title: paths.get(row.id) ?? row.title,
                     }))}
                  />
               </>
            )}
         </div>
      </SettingsLayout>
   )
}
