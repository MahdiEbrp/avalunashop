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
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const BANNERS = 'banners' as const
const READ = 'read' as const
const HTTP_NOT_FOUND_STATUS = 404
const BANNER_NOT_FOUND = 'BANNER NOT FOUND' as const
const BANNER_GET_2 = '[BANNER_GET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const WRITE = 'write' as const
const HTTP_BAD_REQUEST_STATUS = 400
const CATEGORY_NOT_FOUND_2 = 'CATEGORY_NOT_FOUND' as const
const ROOT_PATH = '/' as const
const INVALID_BANNER = 'INVALID BANNER' as const
const BANNER_PATCH_2 = '[BANNER_PATCH]' as const
const BANNER_DELETE_2 = '[BANNER_DELETE]' as const

const bannerPatch = z
   .object({
      label: z.string().trim().min(1).max(LIMIT_120),
      subtitle: z.string().trim().max(200).nullable(),
      ctaLabel: z.string().trim().max(60).nullable(),
      altText: z.string().trim().max(200).nullable(),
      placement: z.enum(BANNER_PLACEMENTS),
      startsAt: z.coerce.date().nullable(),
      endsAt: z.coerce.date().nullable(),
      image: mediaUrlSchema,
      mobileImage: mediaUrlSchema.nullable(),
      linkUrl: z.string().trim().max(LIMIT_300).nullable(),
      isActive: z.boolean(),
      sortOrder: z.number().int().min(0).max(LIMIT_100000),
      categoryIds: z.array(z.string().min(1)).max(LIMIT_50),
   })
   .partial()
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

type RouteContext = Readonly<{ params: Promise<{ bannerId: string }> }>

export async function GET(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, BANNERS, READ))) return forbidden()

   const { bannerId } = await params

   try {
      const banner = await prisma.banner.findUnique({
         where: { id: bannerId },
         include: { categories: true },
      })

      if (!banner)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, BANNER_NOT_FOUND)

      return NextResponse.json(banner)
   } catch (error) {
      console.error(BANNER_GET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function PATCHImpl(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, BANNERS, WRITE))) return forbidden()

   const { bannerId } = await params

   try {
      const { categoryIds, ...data } = bannerPatch.parse(await req.json())

      const existing = await prisma.banner.findUnique({
         where: { id: bannerId },
         select: { id: true, startsAt: true, endsAt: true },
      })

      if (!existing)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, BANNER_NOT_FOUND)

      /* The window is judged on the merged row: patching only `endsAt` to
         before the stored `startsAt` is the same invalid schedule. */
      const startsAt =
         data.startsAt === undefined ? existing.startsAt : data.startsAt
      const endsAt = data.endsAt === undefined ? existing.endsAt : data.endsAt
      if (startsAt && endsAt && endsAt <= startsAt) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, 'INVALID_SCHEDULE')
      }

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

      const banner = await prisma.banner.update({
         where: { id: bannerId },
         data: {
            ...data,
            ...(categoryIds
               ? { categories: { set: categoryIds.map((id) => ({ id })) } }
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

      console.error(BANNER_PATCH_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

async function DELETEImpl(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, BANNERS, WRITE))) return forbidden()

   const { bannerId } = await params

   try {
      const existing = await prisma.banner.findUnique({
         where: { id: bannerId },
         select: { id: true },
      })

      if (!existing)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, BANNER_NOT_FOUND)

      /* A banner can be attached to categories, so detach before deleting —
         otherwise the foreign key answers with a 500. */
      await prisma.banner.update({
         where: { id: bannerId },
         data: { categories: { set: [] } },
      })

      const banner = await prisma.banner.delete({ where: { id: bannerId } })

      revalidatePath(ROOT_PATH)
      revalidatePath('/products')

      return NextResponse.json(banner)
   } catch (error) {
      console.error(BANNER_DELETE_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
