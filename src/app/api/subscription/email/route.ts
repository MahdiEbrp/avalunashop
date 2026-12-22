import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import {
   AUTH_VERIFY_IP_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { UNSUBSCRIBE_TOKEN_PATTERN } from '@/lib/unsubscribe'
import { rejectBannedUser } from '@/lib/user-guard'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const INVALID_UNSUBSCRIBE_TOKEN_2 = 'INVALID_UNSUBSCRIBE_TOKEN' as const
const X_USER_ID = 'X-USER-ID' as const
const UNAUTHORIZED = 'Unauthorized' as const
const SUBSCRIPTION_2 = '[SUBSCRIPTION]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const
const EMAIL_UNSUBSCRIBE = 'email-unsubscribe' as const
const TOKEN = 'token' as const
const CODE = 'code' as const
const P2025_2 = 'P2025' as const
const UNSUBSCRIBE_TOKEN_NOT_FOUND_2 = 'UNSUBSCRIBE_TOKEN_NOT_FOUND' as const

/**
 * Only a CSPRNG token is accepted (see `lib/unsubscribe`): the column's
 * `cuid()` default is enumerable, so a legacy cuid link is rejected with 400
 * before it can reach a query.
 */
const unsubscribeSchema = z.object({
   emailUnsubscribeToken: z.string().trim().regex(UNSUBSCRIBE_TOKEN_PATTERN, {
      message: INVALID_UNSUBSCRIBE_TOKEN_2,
   }),
})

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
            isEmailSubscribed: true,
         },
         select: {
            email: true,
            isEmailSubscribed: true,
         },
      })

      return NextResponse.json({
         email: user.email,
         isEmailSubscribed: user.isEmailSubscribed,
      })
   } catch (error) {
      console.error(SUBSCRIPTION_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

async function DELETEImpl(req: Request) {
   const verdict = await consume(
      limitKey(EMAIL_UNSUBSCRIBE, clientIp(req), TOKEN),
      AUTH_VERIFY_IP_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   try {
      const { emailUnsubscribeToken } = unsubscribeSchema.parse(
         await req.json()
      )

      const user = await prisma.user.update({
         where: {
            emailUnsubscribeToken,
         },
         data: {
            isEmailSubscribed: false,
         },
         select: {
            email: true,
            isEmailSubscribed: true,
         },
      })

      return NextResponse.json({
         email: user.email,
         isEmailSubscribed: user.isEmailSubscribed,
      })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: INVALID_UNSUBSCRIBE_TOKEN_2 },
            { status: 400 }
         )
      }
      /* An unknown (or rotated) token is a missing resource, not a server
         fault: Prisma answers `P2025` and the caller must see 404. */
      if (
         typeof error === 'object' &&
         error !== null &&
         CODE in error &&
         error.code === P2025_2
      ) {
         return NextResponse.json(
            { message: UNSUBSCRIBE_TOKEN_NOT_FOUND_2 },
            { status: 404 }
         )
      }
      console.error(SUBSCRIPTION_2, error)
      return new NextResponse(INTERNAL_ERROR_MESSAGE, { status: 500 })
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
