import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { HOME_SHORTCUTS_KEY } from '@/lib/home-shortcut-settings'
import { shortcutSettingsSchema } from '@/lib/home-shortcuts'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor, forbidden } from '@/lib/require-permission'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { getErrorResponse } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const INVALID_SHORTCUT_CATEGORIES_2 = 'INVALID_SHORTCUT_CATEGORIES' as const
const ROOT_PATH = '/' as const
const ADMIN_SETTINGS_CATEGORY_MENU = '/admin/settings/category-menu' as const
const ADMIN_SETTINGS_SHORTCUTS = '/admin/settings/shortcuts' as const
const INVALID_SHORTCUT_SETTINGS_2 = 'INVALID_SHORTCUT_SETTINGS' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const SHORTCUT_SETTINGS_SAVE_FAILED_2 = 'SHORTCUT_SETTINGS_SAVE_FAILED' as const

const SETTING_UPDATE = 'SETTING_UPDATE' as const
const APP_SETTING = 'AppSetting' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_settings_shortcuts_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

async function PUTImpl(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()
   try {
      const entries = shortcutSettingsSchema.parse(await req.json())
      if (entries.length > 0) {
         const categories = await prisma.category.findMany({
            where: {
               id: { in: entries.map((entry) => entry.categoryId) },
               parentId: null,
               isActive: true,
            },
            select: { id: true },
         })
         if (categories.length !== entries.length)
            return NextResponse.json(
               { message: INVALID_SHORTCUT_CATEGORIES_2 },
               { status: 400 }
            )
      }
      const data = {
         value: JSON.stringify(entries),
         kind: 'Setting' as const,
         group: 'storefront',
         label: runtimeT('labelLine35'),
         isActive: true,
         isSystem: true,
         valueUpdatedAt: new Date(),
         updatedBy: actor.id,
      }
      /* Mutation and audit row commit together; the previous value is read
         inside the transaction so the diff describes the state this save
         actually replaced. An unchanged save writes no audit row. */
      await prisma.$transaction(async (tx) => {
         const previous = await tx.appSetting.findUnique({
            where: { key: HOME_SHORTCUTS_KEY },
            select: { value: true },
         })
         await tx.appSetting.upsert({
            where: { key: HOME_SHORTCUTS_KEY },
            create: { key: HOME_SHORTCUTS_KEY, ...data },
            update: data,
         })
         let previousEntries: unknown = null
         try {
            previousEntries = previous?.value
               ? JSON.parse(previous.value)
               : null
         } catch {
            /* A stored value that no longer parses is recorded as absent;
               the save itself must not fail over the trail's diff. */
            previousEntries = null
         }
         const changes = diffFields({ entries: previousEntries }, { entries })
         if (changes)
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: SETTING_UPDATE,
               entityType: APP_SETTING,
               entityId: HOME_SHORTCUTS_KEY,
               changes,
            })
      })
      revalidatePath(ROOT_PATH)
      revalidatePath(ADMIN_SETTINGS_CATEGORY_MENU)
      revalidatePath(ADMIN_SETTINGS_SHORTCUTS)
      return NextResponse.json({ saved: true })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError)
         return NextResponse.json(
            { message: INVALID_SHORTCUT_SETTINGS_2 },
            { status: 400 }
         )
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         SHORTCUT_SETTINGS_SAVE_FAILED_2
      )
   }
}

export const PUT = withBrowserMutationReceipt(PUTImpl)
