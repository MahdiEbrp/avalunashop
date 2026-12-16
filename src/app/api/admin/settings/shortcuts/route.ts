import { HOME_SHORTCUTS_KEY } from '@/lib/home-shortcut-settings'
import { shortcutSettingsSchema } from '@/lib/home-shortcuts'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor, forbidden } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

export async function PUT(req: Request) {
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
               { message: 'INVALID_SHORTCUT_CATEGORIES' },
               { status: 400 }
            )
      }
      const data = {
         value: JSON.stringify(entries),
         kind: 'Setting' as const,
         group: 'storefront',
         label: 'میانبرهای دسته‌بندی صفحه اصلی',
         isActive: true,
         isSystem: true,
         valueUpdatedAt: new Date(),
         updatedBy: actor.id,
      }
      await prisma.appSetting.upsert({
         where: { key: HOME_SHORTCUTS_KEY },
         create: { key: HOME_SHORTCUTS_KEY, ...data },
         update: data,
      })
      revalidatePath('/')
      revalidatePath('/admin/settings/shortcuts')
      return NextResponse.json({ saved: true })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError)
         return NextResponse.json(
            { message: 'INVALID_SHORTCUT_SETTINGS' },
            { status: 400 }
         )
      return getErrorResponse(500, 'SHORTCUT_SETTINGS_SAVE_FAILED')
   }
}
