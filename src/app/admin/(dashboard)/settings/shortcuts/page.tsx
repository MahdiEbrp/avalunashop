import { isPrimaryAdministrator } from '@/lib/permissions'
import { requireAdminPageActor } from '@/lib/require-admin-page'
import { notFound, redirect } from 'next/navigation'

const CATEGORY_MENU_HOME_SHORTCUTS_PATH =
   '/admin/settings/category-menu#home-shortcuts' as const

/**
 * Keep the old bookmarked URL working while all category configuration now
 * lives on one page. Authorization still runs before the redirect.
 */
export default async function ShortcutSettingsRedirect() {
   const actor = await requireAdminPageActor()
   if (!isPrimaryAdministrator(actor.roles)) notFound()
   redirect(CATEGORY_MENU_HOME_SHORTCUTS_PATH)
}
