import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import {
   AlreadyInstalledError,
   completeInstallSchema,
   completeInstallation,
   firstZodIssue,
   mailInputProblem,
   sealedPasswordAvailableFor,
   validateAdminInput,
} from '@/lib/install'
import {
   INSTALL_COMPLETE_POLICY,
   installRateLimit,
} from '@/lib/install-rate-limit'
import { isInstalled, readInstallationState } from '@/lib/install-state'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { getErrorResponse } from '@/lib/utils'
import { NextRequest, NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const STATUS_FAIL = 'fail' as const
const CODE_ALREADY_INSTALLED = 'ALREADY_INSTALLED' as const
const CONTRACT_UNAVAILABLE = 'unavailable' as const
const STATUS_ERROR = 'error' as const
const CODE_INSTALL_UNAVAILABLE = 'INSTALL_UNAVAILABLE' as const
const CODE_INVALID_JSON = 'INVALID_JSON' as const
const CODE_APP_SETTINGS_ENCRYPTION_KEY = 'APP_SETTINGS_ENCRYPTION_KEY' as const
const CODE_APP_SETTINGS_ENCRYPTION_KEY_REQUIRED =
   'APP_SETTINGS_ENCRYPTION_KEY_REQUIRED' as const
const CODE_MAIL_PASSWORD_REQUIRED = 'MAIL_PASSWORD_REQUIRED' as const
const CONTRACT_PASSWORD = 'password' as const
const CODE_INSTALL_COMPLETE = '[INSTALL_COMPLETE]' as const
const HTTP_STATUS_500 = 500
const CODE_INSTALL_FAILED = 'INSTALL_FAILED' as const
const CONTRACT_COMPLETE = 'complete' as const
const CODE_INVALID_INPUT = 'INVALID_INPUT' as const
const STATUS_SUCCESS = 'success' as const
const ROUTE_ADMIN_LOGIN_PATH = '/admin/login' as const

/** The refusal an already-installed (or unreachable) deployment deserves. */
async function installationRefusal(): Promise<Response | null> {
   const state = await readInstallationState()

   if (isInstalled(state)) {
      return NextResponse.json(
         { status: STATUS_FAIL, message: CODE_ALREADY_INSTALLED },
         { status: 409 }
      )
   }

   if (state.status === CONTRACT_UNAVAILABLE) {
      return NextResponse.json(
         {
            status: STATUS_ERROR,
            message: CODE_INSTALL_UNAVAILABLE,
            reason: state.reason,
         },
         { status: 503 }
      )
   }

   return null
}

function fieldFailure(message: string, field: string): Response {
   return NextResponse.json(
      { status: STATUS_FAIL, message, field },
      { status: 400 }
   )
}

/**
 * The full re-validation of a parsed body: the browser's copy of the rules is a
 * convenience, this is the contract.
 */
async function inputProblem(
   input: z.output<typeof completeInstallSchema>
): Promise<Response | null> {
   const adminProblem = validateAdminInput(input.admin)
   if (adminProblem)
      return fieldFailure(adminProblem.message, adminProblem.field)

   if (!input.mail) return null

   const sealedPasswordAvailable = await sealedPasswordAvailableFor(
      input.mail.user
   )
   const mailProblem = mailInputProblem(input.mail, { sealedPasswordAvailable })

   return mailProblem
      ? fieldFailure(mailProblem.message, mailProblem.field)
      : null
}

/**
 * Everything the route can throw, mapped to the one answer each deserves.
 *
 * `AlreadyInstalledError` means the transaction refused: another request won
 * the race, or a legacy database already has an administrator. Both mean the
 * same thing to the caller.
 */
function failureFromError(error: unknown): Response {
   if (error instanceof AlreadyInstalledError) {
      return NextResponse.json(
         { status: STATUS_FAIL, message: CODE_ALREADY_INSTALLED },
         { status: 409 }
      )
   }

   if (error instanceof SyntaxError) {
      return NextResponse.json(
         { status: STATUS_FAIL, message: CODE_INVALID_JSON },
         { status: 400 }
      )
   }

   if (
      error instanceof Error &&
      error.message.includes(CODE_APP_SETTINGS_ENCRYPTION_KEY)
   ) {
      return NextResponse.json(
         {
            status: STATUS_ERROR,
            message: CODE_APP_SETTINGS_ENCRYPTION_KEY_REQUIRED,
         },
         { status: 503 }
      )
   }

   if (
      error instanceof Error &&
      error.message === CODE_MAIL_PASSWORD_REQUIRED
   ) {
      return fieldFailure(CODE_MAIL_PASSWORD_REQUIRED, CONTRACT_PASSWORD)
   }

   console.error(CODE_INSTALL_COMPLETE, error)
   return getErrorResponse(HTTP_STATUS_500, CODE_INSTALL_FAILED)
}

/**
 * `POST /api/install/complete`
 *
 * The only endpoint that changes installation state, and the only one that
 * creates the first administrator.
 *
 * Layered checks, each of which would be enough on its own:
 *   1. rate limit per IP (an Argon2id hash is expensive by design);
 *   2. install state read *before* parsing the body;
 *   3. full re-validation of every field — the browser's copy of the rules is
 *      a convenience, this is the contract;
 *   4. `completeInstallation()`, which takes a Postgres advisory lock, re-reads
 *      the state inside the transaction and writes the Owner, the SMTP setting
 *      and the completion marker atomically.
 *
 * The response never echoes the password, and it does not reveal whether an
 * e-mail address already existed (there are no administrators to enumerate
 * before the first one).
 */
async function POSTImpl(req: NextRequest) {
   const limited = await installRateLimit(
      req,
      CONTRACT_COMPLETE,
      INSTALL_COMPLETE_POLICY
   )
   if (limited) return limited

   try {
      const refusal = await installationRefusal()
      if (refusal) return refusal

      let input: z.output<typeof completeInstallSchema>
      try {
         input = completeInstallSchema.parse(await req.json())
      } catch (error) {
         if (error instanceof ZodError) {
            const issue = firstZodIssue(error)
            return fieldFailure(CODE_INVALID_INPUT, issue.field)
         }
         throw error
      }

      const problem = await inputProblem(input)
      if (problem) return problem

      const completed = await completeInstallation(input)

      return NextResponse.json(
         {
            status: STATUS_SUCCESS,
            completedAt: completed.completedAt.toISOString(),
            redirectTo: ROUTE_ADMIN_LOGIN_PATH,
         },
         { status: 201, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      return failureFromError(error)
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
