import { adminOnly } from '@/lib/admin-scope'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { hashPassword, validateNewPassword } from '@/lib/password'
import prisma from '@/lib/prisma'
import {
   AUTH_VERIFY_IP_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { revokeSubjectSessions } from '@/lib/session-store'
import { getErrorResponse } from '@/lib/utils'
import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { ZodError, z } from 'zod'

const LIMIT_128 = 128
const OWNER_RESET_VERIFY = 'owner-reset-verify' as const
const RESET_2 = 'reset' as const
const HTTP_BAD_REQUEST_STATUS = 400
const INVALID_PASSWORD = 'INVALID PASSWORD' as const
const SHA256 = 'sha256' as const
const HEX_CONST_DIGEST_CREATE_HAS = 'hex' as const
const INVALID_RESET_LINK = 'INVALID RESET LINK' as const
const ADMIN = 'admin' as const
const SUCCESS = 'success' as const
const OWNER_RESET_2 = '[OWNER_RESET]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const schema = z
   .object({
      token: z.string().regex(/^[a-f0-9]{64}$/),
      password: z.string().max(LIMIT_128),
      confirmation: z.string().max(LIMIT_128),
   })
   .strict()
async function POSTImpl(req: NextRequest) {
   const verdict = await consumeAll([
      {
         key: limitKey(OWNER_RESET_VERIFY, clientIp(req), RESET_2),
         policy: AUTH_VERIFY_IP_POLICY,
      },
   ])
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)
   try {
      const { token, password, confirmation } = schema.parse(await req.json())
      if (validateNewPassword(password, confirmation))
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_PASSWORD)
      const digest = createHash(SHA256)
         .update(token)
         .digest(HEX_CONST_DIGEST_CREATE_HAS)
      /* Only an administrator can hold a reset hash — the column is shared
         with the 30-minute invitation link. `findFirst` rather than
         `findUnique` because the filter is no longer a bare unique key. */
      const owner = await prisma.user.findFirst({
         where: { passwordResetHash: digest, ...adminOnly() },
         select: { id: true, email: true, passwordResetExpiresAt: true },
      })
      if (
         !owner?.passwordResetExpiresAt ||
         owner.passwordResetExpiresAt <= new Date()
      )
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_RESET_LINK)
      const passwordHash = await hashPassword(password)
      await revokeSubjectSessions(ADMIN, owner.id)
      const updated = await prisma.user.updateMany({
         where: {
            id: owner.id,
            email: owner.email,
            passwordResetHash: digest,
            passwordResetExpiresAt: { gt: new Date() },
         },
         data: {
            passwordHash,
            passwordUpdatedAt: new Date(),
            passwordResetHash: null,
            passwordResetExpiresAt: null,
         },
      })
      if (updated.count !== 1)
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_RESET_LINK)
      // Close the window in which a session could be issued while the password was changing.
      await revokeSubjectSessions(ADMIN, owner.id)
      return NextResponse.json({ status: SUCCESS })
   } catch (error) {
      if (error instanceof ZodError || error instanceof SyntaxError)
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_RESET_LINK)
      console.error(OWNER_RESET_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
