import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_100000 = 100_000
const HTTP_INTERNAL_ERROR_STATUS = 500
const BANNERS = 'banners' as const
const WRITE = 'write' as const
const HTTP_BAD_REQUEST_STATUS = 400
const DUPLICATE_BANNER_2 = 'DUPLICATE_BANNER' as const
const HTTP_NOT_FOUND_STATUS = 404
const BANNER_NOT_FOUND = 'BANNER NOT FOUND' as const
const ROOT_PATH = '/' as const
const INVALID_REORDER = 'INVALID REORDER' as const
const BANNERS_REORDER_2 = '[BANNERS_REORDER]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const reorderSchema = z.object({
   items: z
      .array(
         z.object({
            id: z.string().min(1),
            sortOrder: z.number().int().min(0).max(LIMIT_100000),
         })
      )
      .min(1)
      .max(HTTP_INTERNAL_ERROR_STATUS),
})

/** Persists banner ordering in one transaction. */
async function PATCHImpl(req: Request) {
   if (!(await requirePermission(req, BANNERS, WRITE))) return forbidden()

   try {
      const { items } = reorderSchema.parse(await req.json())
      const ids = items.map((item) => item.id)
      if (new Set(ids).size !== ids.length) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, DUPLICATE_BANNER_2)
      }
      const found = await prisma.banner.count({
         where: { id: { in: ids } },
      })
      if (found !== ids.length) {
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, BANNER_NOT_FOUND)
      }

      await prisma.$transaction(
         items.map((item) =>
            prisma.banner.update({
               where: { id: item.id },
               data: { sortOrder: item.sortOrder },
            })
         )
      )

      revalidatePath(ROOT_PATH)
      return NextResponse.json({ updated: items.length })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         if (error instanceof ZodError) {
            return getErrorResponse(
               HTTP_BAD_REQUEST_STATUS,
               INVALID_REORDER,
               error
            )
         }
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_REORDER)
      }
      console.error(BANNERS_REORDER_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
