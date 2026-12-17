import { categoryMenuSchema } from '@/lib/category-menu'
import { CATEGORY_MENU_KEY } from '@/lib/category-menu-settings'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor, forbidden } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { revalidatePath, revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

export async function PUT(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()
   try {
      const entries = categoryMenuSchema.parse(await req.json())
      if (entries.length > 0) {
         const categories = await prisma.category.findMany({
            where: {
               id: { in: entries.map((entry) => entry.categoryId) },
            },
            select: { id: true },
         })
         if (categories.length !== entries.length)
            return NextResponse.json(
               { message: 'INVALID_MENU_CATEGORIES' },
               { status: 400 }
            )
      }
      const data = {
         value: JSON.stringify(entries),
         kind: 'Setting' as const,
         group: 'storefront',
         label: 'نمایش و ترتیب دسته‌ها در منو',
         isActive: true,
         isSystem: true,
         valueUpdatedAt: new Date(),
         updatedBy: actor.id,
      }
      await prisma.appSetting.upsert({
         where: { key: CATEGORY_MENU_KEY },
         create: { key: CATEGORY_MENU_KEY, ...data },
         update: data,
      })
      revalidateTag('category-menu', { expire: 0 })
      revalidatePath('/', 'layout')
      revalidatePath('/admin/settings/category-menu')
      return NextResponse.json({ saved: true })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError)
         return NextResponse.json(
            { message: 'INVALID_MENU_SETTINGS' },
            { status: 400 }
         )
      return getErrorResponse(500, 'MENU_SETTINGS_SAVE_FAILED')
   }
}
