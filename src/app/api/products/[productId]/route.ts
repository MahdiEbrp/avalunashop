import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'

const PRODUCT_ID_IS_REQUIRED = 'Product id is required' as const
const PUBLISHED_2 = 'PUBLISHED' as const
const PRODUCT_NOT_FOUND = 'Product not found' as const
const PRODUCT_DELETE_2 = '[PRODUCT_DELETE]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

export async function GET(
   req: Request,
   { params }: { params: Promise<{ productId: string }> }
) {
   const { productId } = await params

   try {
      if (!productId) {
         return new NextResponse(PRODUCT_ID_IS_REQUIRED, { status: 400 })
      }

      const product = await prisma.product.findFirst({
         where: { id: productId, status: PUBLISHED_2 },
         include: {
            categories: true,
            brand: true,
         },
      })
      if (!product) {
         return new NextResponse(PRODUCT_NOT_FOUND, { status: 404 })
      }

      return NextResponse.json(product)
   } catch (error) {
      console.error(PRODUCT_DELETE_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}
