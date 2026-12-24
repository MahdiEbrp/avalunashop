import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { rejectBannedUser } from '@/lib/user-guard'
import { NextResponse } from 'next/server'

const X_USER_ID = 'X-USER-ID' as const
const UNAUTHORIZED = 'Unauthorized' as const
const SUBSCRIPTION_2 = '[SUBSCRIPTION]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

async function POSTImpl(req: Request) {
   try {
      const userId = req.headers.get(X_USER_ID)

      if (!userId) {
         return new NextResponse(UNAUTHORIZED, { status: 401 })
      }

      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const user = await prisma.user.update({
         where: {
            id: userId,
         },
         data: {
            isPhoneSubscribed: true,
         },
         select: {
            phone: true,
            isPhoneSubscribed: true,
         },
      })

      return NextResponse.json({
         phone: user.phone,
         isPhoneSubscribed: user.isPhoneSubscribed,
      })
   } catch (error) {
      console.error(SUBSCRIPTION_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

async function DELETEImpl(req: Request) {
   try {
      const userId = req.headers.get(X_USER_ID)

      if (!userId) {
         return new NextResponse(UNAUTHORIZED, { status: 401 })
      }

      const banned = await rejectBannedUser(userId)
      if (banned) return banned

      const user = await prisma.user.update({
         where: {
            id: userId,
         },
         data: {
            isPhoneSubscribed: false,
         },
         select: {
            phone: true,
            isPhoneSubscribed: true,
         },
      })

      return NextResponse.json({
         phone: user.phone,
         isPhoneSubscribed: user.isPhoneSubscribed,
      })
   } catch (error) {
      console.error(SUBSCRIPTION_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
