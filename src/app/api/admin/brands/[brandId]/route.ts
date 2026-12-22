import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const PAIR_COUNT = 2
const PERCENT_SCALE = 100
const HTTP_INTERNAL_ERROR_STATUS = 500
const AT_LEAST_ONE_FIELD_IS_REQUIRED = 'At least one field is required' as const
const BRANDS = 'brands' as const
const READ = 'read' as const
const BRAND_ID_REQUIRED_2 = 'BRAND_ID_REQUIRED' as const
const BRAND_NOT_FOUND_2 = 'BRAND_NOT_FOUND' as const
const PRIVATE_NO_STORE = 'private, no-store' as const
const ADMIN_BRAND_GET_2 = '[ADMIN_BRAND_GET]' as const
const BRAND_READ_FAILED_2 = 'BRAND_READ_FAILED' as const
const WRITE = 'write' as const
const INVALID_BRAND_2 = 'INVALID_BRAND' as const
const CODE = 'code' as const
const P2025_2 = 'P2025' as const
const P2002_2 = 'P2002' as const
const BRAND_ALREADY_EXISTS_2 = 'BRAND_ALREADY_EXISTS' as const
const ADMIN_BRAND_PATCH_2 = '[ADMIN_BRAND_PATCH]' as const
const BRAND_UPDATE_FAILED_2 = 'BRAND_UPDATE_FAILED' as const
const BRAND_HAS_PRODUCTS_2 = 'BRAND_HAS_PRODUCTS' as const
const ADMIN_BRAND_DELETE_2 = '[ADMIN_BRAND_DELETE]' as const
const BRAND_DELETE_FAILED_2 = 'BRAND_DELETE_FAILED' as const

interface RouteContext {
   params: Promise<{ brandId: string }>
}

const brandPatchSchema = z
   .object({
      title: z.string().trim().min(PAIR_COUNT).max(PERCENT_SCALE).optional(),
      description: z
         .string()
         .trim()
         .max(HTTP_INTERNAL_ERROR_STATUS)
         .nullable()
         .optional(),
      logo: mediaUrlSchema.nullable().optional(),
   })
   .refine((value) => Object.keys(value).length > 0, {
      message: AT_LEAST_ONE_FIELD_IS_REQUIRED,
   })

export async function GET(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, BRANDS, READ))) return forbidden()

   try {
      const { brandId } = await context.params
      if (!brandId)
         return NextResponse.json(
            { message: BRAND_ID_REQUIRED_2 },
            { status: 400 }
         )
      const brand = await prisma.brand.findUnique({
         where: { id: brandId },
         include: { _count: { select: { products: true } } },
      })
      if (!brand)
         return NextResponse.json(
            { message: BRAND_NOT_FOUND_2 },
            { status: 404 }
         )
      return NextResponse.json(brand, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE },
      })
   } catch (error) {
      console.error(ADMIN_BRAND_GET_2, error)
      return NextResponse.json(
         { message: BRAND_READ_FAILED_2 },
         { status: 500 }
      )
   }
}

async function PATCHImpl(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, BRANDS, WRITE))) return forbidden()

   try {
      const { brandId } = await context.params
      if (!brandId)
         return NextResponse.json(
            { message: BRAND_ID_REQUIRED_2 },
            { status: 400 }
         )
      const input = brandPatchSchema.parse(await req.json())
      const brand = await prisma.brand.update({
         where: { id: brandId },
         data: input,
      })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(brand)
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json({ message: INVALID_BRAND_2 }, { status: 400 })
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2025_2
      ) {
         return NextResponse.json(
            { message: BRAND_NOT_FOUND_2 },
            { status: 404 }
         )
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2002_2
      ) {
         return NextResponse.json(
            { message: BRAND_ALREADY_EXISTS_2 },
            { status: 409 }
         )
      }
      console.error(ADMIN_BRAND_PATCH_2, error)
      return NextResponse.json(
         { message: BRAND_UPDATE_FAILED_2 },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, context: RouteContext) {
   if (!(await requirePermission(req, BRANDS, WRITE))) return forbidden()

   try {
      const { brandId } = await context.params
      if (!brandId)
         return NextResponse.json(
            { message: BRAND_ID_REQUIRED_2 },
            { status: 400 }
         )
      const existing = await prisma.brand.findUnique({
         where: { id: brandId },
         select: { id: true },
      })
      if (!existing)
         return NextResponse.json(
            { message: BRAND_NOT_FOUND_2 },
            { status: 404 }
         )

      const products = await prisma.product.count({ where: { brandId } })
      if (products > 0) {
         return NextResponse.json(
            { message: BRAND_HAS_PRODUCTS_2 },
            { status: 409 }
         )
      }

      await prisma.brand.delete({ where: { id: brandId } })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json({ deleted: true })
   } catch (error) {
      console.error(ADMIN_BRAND_DELETE_2, error)
      return NextResponse.json(
         { message: BRAND_DELETE_FAILED_2 },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
