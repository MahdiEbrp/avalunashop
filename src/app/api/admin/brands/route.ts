import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { CATALOG_TAG } from '@/lib/catalog'
import { mediaUrlSchema } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { revalidateTag } from 'next/cache'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const MIN_TITLE_2 = 2
const MAX_TITLE_100 = 100
const MAX_DESCRIPTION_500 = 500
const CONTRACT_BRANDS = 'brands' as const
const READ_ACCESS = 'read' as const
const SORT_ASCENDING = 'asc' as const
const PRIVATE_NO_STORE_HEADER = 'private, no-store' as const
const CODE_ADMIN_BRANDS_GET = '[ADMIN_BRANDS_GET]' as const
const CODE_BRANDS_READ_FAILED = 'BRANDS_READ_FAILED' as const
const WRITE_ACCESS = 'write' as const
const CODE_INVALID_BRAND = 'INVALID_BRAND' as const
const CONTRACT_CODE = 'code' as const
const CONTRACT_P2002 = 'P2002' as const
const CODE_BRAND_ALREADY_EXISTS = 'BRAND_ALREADY_EXISTS' as const
const CODE_ADMIN_BRANDS_POST = '[ADMIN_BRANDS_POST]' as const
const CODE_BRAND_CREATE_FAILED = 'BRAND_CREATE_FAILED' as const

const brandSchema = z.object({
   title: z.string().trim().min(MIN_TITLE_2).max(MAX_TITLE_100),
   description: z
      .string()
      .trim()
      .max(MAX_DESCRIPTION_500)
      .optional()
      .nullable(),
   logo: mediaUrlSchema.optional().nullable(),
})

export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_BRANDS, READ_ACCESS)))
      return forbidden()

   try {
      const brands = await prisma.brand.findMany({
         include: { _count: { select: { products: true } } },
         orderBy: { title: SORT_ASCENDING },
      })
      return NextResponse.json(brands, {
         headers: { 'Cache-Control': PRIVATE_NO_STORE_HEADER },
      })
   } catch (error) {
      console.error(CODE_ADMIN_BRANDS_GET, error)
      return NextResponse.json(
         { message: CODE_BRANDS_READ_FAILED },
         { status: 500 }
      )
   }
}

async function POSTImpl(req: Request) {
   if (!(await requirePermission(req, CONTRACT_BRANDS, WRITE_ACCESS)))
      return forbidden()

   try {
      const input = brandSchema.parse(await req.json())
      const brand = await prisma.brand.create({ data: input })
      revalidateTag(CATALOG_TAG, { expire: 0 })
      return NextResponse.json(brand, { status: 201 })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_BRAND },
            { status: 400 }
         )
      }
      if (
         typeof error === 'object' &&
         error !== null &&
         CONTRACT_CODE in error &&
         error.code === CONTRACT_P2002
      ) {
         return NextResponse.json(
            { message: CODE_BRAND_ALREADY_EXISTS },
            { status: 409 }
         )
      }
      console.error(CODE_ADMIN_BRANDS_POST, error)
      return NextResponse.json(
         { message: CODE_BRAND_CREATE_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
