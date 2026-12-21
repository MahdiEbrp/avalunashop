import prisma from '@/lib/prisma'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'

const STATUS_FAIL = 'fail' as const
const CODE_ACCOUNT_BANNED = 'ACCOUNT_BANNED' as const

/**
 * Verifies that a customer account has not been banned by an administrator.
 * Returns a 403 response when `isBanned` is true, or `null` when allowed.
 */
export async function rejectBannedUser(
   userId: string
): Promise<NextResponse | null> {
   const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { isBanned: true },
   })

   if (user?.isBanned) {
      return NextResponse.json(
         { status: STATUS_FAIL, message: CODE_ACCOUNT_BANNED },
         { status: 403, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   }

   return null
}
