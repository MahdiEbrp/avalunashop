import { contactSchema } from '@/lib/admin/user-contact'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { PASSWORD_PROBLEM } from '@/lib/customer-auth'
import { hashPassword } from '@/lib/password'
import { validateNewPassword } from '@/lib/password-policy'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consumeAll,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { getErrorResponse } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const LIMIT_120 = 120
const HTTP_INTERNAL_ERROR_STATUS = 500
const LIMIT_20 = 20
const EMAIL_TAKEN_2 = 'EMAIL_TAKEN' as const
const PHONE_TAKEN_2 = 'PHONE_TAKEN' as const
const USERNAME_TAKEN_2 = 'USERNAME_TAKEN' as const
const USERS = 'users' as const
const WRITE = 'write' as const
const ADMIN_USERS_CREATE = 'admin-users-create' as const
const HTTP_CONFLICT_STATUS = 409
const USER_CREATE_2 = 'USER_CREATE' as const
const USER_2 = 'User' as const
const HTTP_BAD_REQUEST_STATUS = 400
const INVALID_USER_2 = 'INVALID_USER' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const
const USER_ALREADY_EXISTS = 'USER ALREADY EXISTS' as const
const ADMIN_USER_CREATE_2 = '[ADMIN_USER_CREATE]' as const
const INTERNAL_ERROR_MESSAGE = 'Internal error' as const

const adminUsersT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: 'adminUsers',
})

/**
 * Create a customer, from the admin panel.
 *
 * Deliberately narrow: it creates a *customer* and nothing else. An
 * administrator is not created here — they are invited, with a one-time link,
 * by the route at `owners/new`. Keeping the two apart is the point of D4/the
 * checklist's «دعوت، نه تعیین رمز»: there is no code path in this panel that
 * accepts a password an operator typed for someone else.
 *
 * The one password it may set is the *customer* password
 * (`customerPasswordHash`), optionally, next to a username — the storefront
 * door. It never touches the admin `passwordHash`: an operator-typed secret
 * must not become a way into the panel. The account is created unverified,
 * with `isCustomer: true` and no `UserRole`; with only a username + customer
 * password (no email or phone) it is a pure username customer.
 */
const createUserSchema = contactSchema
   .and(
      z.object({
         name: z.string().trim().min(1).max(LIMIT_120),
         /* The wizard's second step collects an address; it is optional because an
         operator adding a walk-in customer often does not have one yet. */
         address: z
            .object({
               address: z
                  .string()
                  .trim()
                  .min(1)
                  .max(HTTP_INTERNAL_ERROR_STATUS),
               city: z.string().trim().min(1).max(LIMIT_120),
               postalCode: z.string().trim().max(LIMIT_20).optional(),
            })
            .optional(),
         /* The third step's consent, recorded on the row rather than assumed. */
         subscribeEmail: z.boolean().default(false),
         subscribePhone: z.boolean().default(false),
         /* Optional customer-door credential. Blank means "not provided", the
         same convention the contact fields use. */
         customerPassword: z.preprocess(
            (value) =>
               typeof value === 'string' && value === '' ? undefined : value,
            z.string().max(200).optional()
         ),
      })
   )
   .superRefine((value, context) => {
      /* A username alone is not a way in: without email or phone, the customer
      password is what makes the account reachable, so both are required. */
      if (
         !value.email &&
         !value.phone &&
         !(value.username && value.customerPassword)
      ) {
         context.addIssue({
            code: 'custom',
            path: ['email'],
            message: adminUsersT('customerCredentialContactRequired'),
         })
      }
      if (value.customerPassword && !value.username) {
         context.addIssue({
            code: 'custom',
            path: ['customerPassword'],
            message: adminUsersT('customerPasswordNeedsUsername'),
         })
      }
      if (value.customerPassword) {
         const problem = validateNewPassword(
            value.customerPassword,
            value.customerPassword
         )
         if (problem) {
            context.addIssue({
               code: 'custom',
               path: ['customerPassword'],
               message: PASSWORD_PROBLEM[problem].message,
            })
         }
      }
   })

const createdSelect = {
   id: true,
   name: true,
   email: true,
   phone: true,
   username: true,
   isCustomer: true,
   createdAt: true,
} as const

/**
 * Which of the two contact values is already in the table, if any.
 *
 * Checked before the insert so the common case — an address already known —
 * answers 409 with a code a form can act on, rather than a P2002 the client has
 * to parse. The order matters only for the message: email first, because
 * operators add a phone-only customer far more often than the reverse.
 */
async function findTakenContact(
   email: string | null,
   phone: string | undefined,
   username: string | undefined
) {
   if (email) {
      const existing = await prisma.user.findUnique({
         where: { email },
         select: { id: true },
      })
      if (existing) return EMAIL_TAKEN_2
   }
   if (phone) {
      const existing = await prisma.user.findUnique({
         where: { phone },
         select: { id: true },
      })
      if (existing) return PHONE_TAKEN_2
   }
   if (username) {
      const existing = await prisma.user.findUnique({
         where: { username },
         select: { id: true },
      })
      if (existing) return USERNAME_TAKEN_2
   }
   return null
}

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, USERS, WRITE)
   if (!actor) return forbidden()

   const limit = await consumeAll([
      {
         key: limitKey(ADMIN_USERS_CREATE, clientIp(req), actor.id),
         policy: ADMIN_WRITE_POLICY,
      },
   ])
   if (!limit.allowed) return tooManyRequests(limit.retryAfterSeconds)

   try {
      /* `contactSchema` normalises on the way in: Persian digits become Latin
         and `+98…` becomes `09…`, so the row holds one spelling of a number no
         matter which client created it. The form does the same, and neither
         copy is trusted to be the only one. */
      const input = createUserSchema.parse(await req.json())
      const email = input.email?.toLowerCase() ?? null

      const taken = await findTakenContact(email, input.phone, input.username)
      if (taken) return getErrorResponse(HTTP_CONFLICT_STATUS, taken)

      const customerPasswordHash = input.customerPassword
         ? await hashPassword(input.customerPassword)
         : null

      const created = await prisma.$transaction(async (tx) => {
         const user = await tx.user.create({
            data: {
               name: input.name,
               email,
               phone: input.phone ?? null,
               username: input.username ?? null,
               customerPasswordHash,
               isCustomer: true,
               /* Created by an operator, not by the person: nothing about the
                  contact details has been proven yet. */
               isEmailVerified: false,
               isPhoneVerified: false,
               isEmailSubscribed: input.subscribeEmail,
               isPhoneSubscribed: input.subscribePhone,
            },
            select: createdSelect,
         })

         if (input.address) {
            await tx.address.create({
               data: {
                  userId: user.id,
                  address: input.address.address,
                  city: input.address.city,
                  postalCode: input.address.postalCode ?? '',
                  /* "Same as the account" is the normal case for a customer an
                     operator adds on their behalf. */
                  phone: input.phone ?? '',
               },
            })
         }

         /* In the same transaction as the row it describes: an audit entry for
            a user that was rolled back would be worse than none. */
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: USER_CREATE_2,
            entityType: USER_2,
            entityId: user.id,
            metadata: {
               isCustomer: true,
               hasAddress: Boolean(input.address),
               hasUsername: Boolean(input.username),
               hasCustomerPassword: Boolean(customerPasswordHash),
            },
         })

         return user
      })

      return NextResponse.json(created, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_USER_2, error)
      }
      if (error instanceof SyntaxError) {
         return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_USER_2)
      }
      if (
         error &&
         typeof error === 'object' &&
         CODE in error &&
         error.code === P2002_2
      ) {
         /* The pre-checks cover the quiet path; this covers the race between
            two operators creating the same customer at once. */
         return getErrorResponse(HTTP_CONFLICT_STATUS, USER_ALREADY_EXISTS)
      }
      console.error(ADMIN_USER_CREATE_2, error)
      return getErrorResponse(
         HTTP_INTERNAL_ERROR_STATUS,
         INTERNAL_ERROR_MESSAGE
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
