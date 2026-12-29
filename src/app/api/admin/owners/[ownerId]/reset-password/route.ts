import config from '@/config/site'
import { adminOnly } from '@/lib/admin-scope'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { sendMail } from '@/lib/mail'
import prisma from '@/lib/prisma'
import {
   AUTH_SEND_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { absoluteUrl } from '@/lib/site-url'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { getErrorResponse } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { NextRequest, NextResponse } from 'next/server'
import { createHash, randomBytes } from 'node:crypto'

const USERS = 'users' as const
const WRITE = 'write' as const
const HTTP_FORBIDDEN_STATUS = 403
const FORBIDDEN_2 = 'FORBIDDEN' as const
const OWNER_RESET = 'owner-reset' as const
const HTTP_NOT_FOUND_STATUS = 404
const OWNER_NOT_FOUND = 'OWNER NOT FOUND' as const
const HTTP_CONFLICT_STATUS = 409
const OWNER_HAS_NO_EMAIL = 'OWNER HAS NO EMAIL' as const
const CONST_TOKEN_RANDOM_BYTES__32 = 32
const STRING_CONST_TOKEN_RANDOM_BYTE = 'hex' as const
const SHA256 = 'sha256' as const
const PASSWORD_RESET_EXPIRES_AT_30 = 30
const PASSWORD_RESET_EXPIRES_AT_60000 = 60_000
const OWNER_CHANGED = 'OWNER CHANGED' as const
const ADMIN_LOGIN_RESET_PASSWORD = '/admin/login/reset-password' as const
const SENT = 'sent' as const
const OWNER_RESET_CLEANUP_2 = '[OWNER_RESET_CLEANUP]' as const
const OWNER_RESET_SEND_2 = '[OWNER_RESET_SEND]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const RESET_DELIVERY_FAILED = 'RESET DELIVERY FAILED' as const
const USER_PASSWORD_RESET = 'USER_PASSWORD_RESET' as const
const USER = 'User' as const
const EMAIL = 'email' as const

const HTML_LINK_URL_PLACEHOLDER = '{value0}' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_owners_ownerId_reset_password_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

async function POSTImpl(
   req: NextRequest,
   { params }: Readonly<{ params: Promise<{ ownerId: string }> }>
) {
   const actor = await requirePermission(req, USERS, WRITE)
   if (!actor) return forbidden()
   const { ownerId } = await params
   if (actor.id !== ownerId)
      return getErrorResponse(HTTP_FORBIDDEN_STATUS, FORBIDDEN_2)
   /* The rest of this file uses it as a plain id — rate-limit keys, `where`
      clauses, cleanup queries — so the narrowing happens once, here. */
   const actorId = actor.id
   const limit = await consumeAll([
      {
         key: limitKey(OWNER_RESET, clientIp(req), actorId),
         policy: AUTH_SEND_POLICY,
      },
   ])
   if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds)
   let digest = ''
   try {
      /* Scoped to administrators even though `actorId === ownerId` was checked
         above: the identity of the account is settled, but a customer id that
         somehow got an admin token must not be able to mint a reset link. */
      const owner = await prisma.user.findFirst({
         where: { id: actorId, ...adminOnly() },
         select: { email: true },
      })
      if (!owner)
         return getErrorResponse(HTTP_NOT_FOUND_STATUS, OWNER_NOT_FOUND)
      /* An administrator without an address cannot receive the link. The
         install wizard requires one, so this is a data-integrity guard rather
         than a branch an operator is expected to hit — but the column is
         nullable now, and mailing "" would fail later with a worse message. */
      if (!owner.email)
         return getErrorResponse(HTTP_CONFLICT_STATUS, OWNER_HAS_NO_EMAIL)
      const token = randomBytes(CONST_TOKEN_RANDOM_BYTES__32).toString(
         STRING_CONST_TOKEN_RANDOM_BYTE
      )
      digest = createHash(SHA256)
         .update(token)
         .digest(STRING_CONST_TOKEN_RANDOM_BYTE)
      /* The reset challenge and its audit row commit together; the mail
         cannot join the transaction, so it is sent after commit and the
         cleanup below still invalidates the link if delivery fails. The
         trail records only that a reset was issued, never the token. */
      const challenge = await prisma.$transaction(async (tx) => {
         const updated = await tx.user.updateMany({
            where: { id: actorId, email: owner.email },
            data: {
               passwordResetHash: digest,
               passwordResetExpiresAt: new Date(
                  Date.now() +
                     PASSWORD_RESET_EXPIRES_AT_30 *
                        PASSWORD_RESET_EXPIRES_AT_60000
               ),
            },
         })
         if (updated.count === 1)
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: USER_PASSWORD_RESET,
               entityType: USER,
               entityId: ownerId,
               metadata: { delivery: EMAIL },
            })
         return updated
      })
      if (challenge.count !== 1)
         return getErrorResponse(HTTP_CONFLICT_STATUS, OWNER_CHANGED)
      const url = `${absoluteUrl(ADMIN_LOGIN_RESET_PASSWORD)}#${token}`
      await sendMail({
         name: config.name,
         to: owner.email,
         subject: runtimeT('subjectLine65'),
         html: runtimeT
            .raw('htmlLine66')
            .replace(HTML_LINK_URL_PLACEHOLDER, url),
      })
      return NextResponse.json({ status: SENT })
   } catch (error) {
      if (digest)
         await prisma.user
            .updateMany({
               where: { id: actorId, passwordResetHash: digest },
               data: { passwordResetHash: null, passwordResetExpiresAt: null },
            })
            .catch((cleanupError: unknown) => {
               console.error(OWNER_RESET_CLEANUP_2, cleanupError)
            })
      console.error(OWNER_RESET_SEND_2, error)
      return getErrorResponse(HTTP_INTERNAL_ERROR_STATUS, RESET_DELIVERY_FAILED)
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
