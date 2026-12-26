import { BANNER_PLACEMENTS } from '@/lib/banners'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { getErrorResponse } from '@/lib/utils'
import { revalidatePath } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_120 = 120
const LIMIT_300 = 300
const LIMIT_100000 = 100_000
const LIMIT_50 = 50
const BANNERS = 'banners' as const
const READ = 'read' as const
const SORT_ASCENDING = 'asc' as const
const SORT_DESCENDING = 'desc' as const
const BANNERS_GET_2 = '[BANNERS_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const WRITE = 'write' as const
const HTTP_BAD_REQUEST_STATUS = 400
const CATEGORY_NOT_FOUND_2 = 'CATEGORY_NOT_FOUND' as const
const ROOT_PATH = '/' as const
const INVALID_BANNER = 'INVALID BANNER' as const
const BANNERS_POST_2 = '[BANNERS_POST]' as const

/**
 * Banners are the storefront hero strip. They are not part of the catalogue
 * cache, so a write invalidates the home page itself.
 */
const bannerBody = z
   .object({
      label: z.string().trim().min(1).max(LIMIT_120),
      subtitle: z.string().trim().max(200).optional().nullable(),
      ctaLabel: z.string().trim().max(60).optional().nullable(),
      altText: z.string().trim().max(200).optional().nullable(),
      placement: z.enum(BANNER_PLACEMENTS).optional(),
      startsAt: z.coerce.date().optional().nullable(),
      endsAt: z.coerce.date().optional().nullable(),
      image: mediaUrlSchema,
      mobileImage: mediaUrlSchema.optional().nullable(),
      linkUrl: z.string().trim().max(LIMIT_300).optional().nullable(),
      isActive: z.boolean().optional(),
      sortOrder: z.number().int().min(0).max(LIMIT_100000).optional(),
      categoryIds: z.array(z.string().min(1)).max(LIMIT_50).optional(),
   })
   .refine(
      (value) =>
         !value.startsAt || !value.endsAt || value.endsAt > value.startsAt,
      { message: 'INVALID_SCHEDULE', path: ['endsAt'] }
   )

export async function GET(req: Request) {
   if (!(await requirePermission(req, BANNERS, READ))) return forbidden()

   try {
      const banners = await prisma.banner.findMany({
         include: { categories: true },
         orderBy: [
            { sortOrder: SORT_ASCENDING },
            { createdAt: SORT_DESCENDING },
         ],
      })

      return NextResponse.json(banners)
   } catch (error) {
      console.error(BANNERS_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function POSTImpl(req: Request) {
   if (!(await requirePermission(req, BANNERS, WRITE))) return forbidden()

   try {
      const { categoryIds, ...data } = bannerBody.parse(await req.json())
      if (categoryIds && categoryIds.length > 0) {
         const found = await prisma.category.findMany({
            where: { id: { in: categoryIds } },
            select: { id: true },
         })
         if (found.length !== new Set(categoryIds).size) {
            return getErrorResponse(
               HTTP_BAD_REQUEST_STATUS,
               CATEGORY_NOT_FOUND_2
            )
         }
      }
      const banner = await prisma.banner.create({
         data: {
            ...data,
            ...(categoryIds
               ? { categories: { connect: categoryIds.map((id) => ({ id })) } }
               : {}),
         },
         include: { categories: true },
      })

      revalidatePath(ROOT_PATH)
      revalidatePath('/products')

      return NextResponse.json(banner)
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_BANNER, error)
      }

      console.error(BANNERS_POST_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
