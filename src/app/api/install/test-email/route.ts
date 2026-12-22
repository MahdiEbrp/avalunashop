import config from '@/config/site'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import {
   type MailConfigInput,
   mailConfigSchema,
   mailInputProblem,
   sealedPasswordAvailableFor,
} from '@/lib/install'
import {
   INSTALL_TEST_EMAIL_POLICY,
   installRateLimit,
} from '@/lib/install-rate-limit'
import { isInstalled, readInstallationState } from '@/lib/install-state'
import { type MailDeliveryResult, deliverTestMail } from '@/lib/mail'
import {
   MAIL_SETTING_ID,
   type MailConfiguration,
   type MailSettingRow,
   assembleMailConfiguration,
   databaseMailConfiguration,
   environmentMailConfiguration,
   isMailPasswordConfigured,
} from '@/lib/mail-settings'
import prisma from '@/lib/prisma'
import { getErrorResponse } from '@/lib/utils'
import { isEmailValid } from '@/lib/validators'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { NextRequest, NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const INSTALL_TEST_MAIL_BODY = 'installTestMailBody' as const

const PERSIAN_LOCALE = 'fa' as const
const API_CONST_API_T_CREATE_TRANS = 'api' as const
const LIMIT_5 = 5
const HTTP_OK_STATUS = 200
const DATABASE = 'database' as const
const FAIL = 'fail' as const
const ALREADY_INSTALLED_2 = 'ALREADY_INSTALLED' as const
const HTTP_CONFLICT_STATUS = 409
const UNAVAILABLE = 'unavailable' as const
const ERROR = 'error' as const
const INSTALL_UNAVAILABLE_2 = 'INSTALL_UNAVAILABLE' as const
const HTTP_BAD_REQUEST_STATUS = 400
const INVALID_JSON_2 = 'INVALID_JSON' as const
const INVALID_INPUT_2 = 'INVALID_INPUT' as const
const APP_SETTINGS_ENCRYPTION_KEY_2 = 'APP_SETTINGS_ENCRYPTION_KEY' as const
const APP_SETTINGS_ENCRYPTION_KEY_REQUIRED_2 =
   'APP_SETTINGS_ENCRYPTION_KEY_REQUIRED' as const
const INSTALL_TEST_EMAIL_2 = '[INSTALL_TEST_EMAIL]' as const
const HTTP_INTERNAL_ERROR_STATUS = 500
const MAIL_TEST_FAILED_2 = 'MAIL_TEST_FAILED' as const
const TEST_EMAIL = 'test-email' as const
const INVALID_EMAIL_2 = 'INVALID_EMAIL' as const
const MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED_2 =
   'MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED' as const
const INSTALL_TEST_MAIL_SUBJECT = 'installTestMailSubject' as const
const SUCCESS = 'success' as const
const MAIL_SENT_2 = 'MAIL_SENT' as const
const LIMIT_502 = 502

const apiT = createTranslator({
   locale: PERSIAN_LOCALE,
   messages,
   namespace: API_CONST_API_T_CREATE_TRANS,
})

const bodySchema = z.object({
   to: z.string().trim().min(LIMIT_5).max(HTTP_OK_STATUS),
   /* Optional, so a retry can reuse the account that was just sealed. */
   mail: mailConfigSchema.optional(),
})

const STORED_SELECT = {
   service: true,
   host: true,
   port: true,
   secure: true,
   user: true,
   passwordEncrypted: true,
} as const

async function storedMailSetting(): Promise<MailSettingRow | null> {
   return await prisma.mailSetting.findUnique({
      where: { id: MAIL_SETTING_ID },
      select: STORED_SELECT,
   })
}

/** A typed account with a password, tested as typed. */
function typedConfiguration(
   mail: z.output<typeof mailConfigSchema>
): MailConfiguration | null {
   if (!mail.password) return null

   return assembleMailConfiguration(
      {
         service: mail.service,
         host: mail.host,
         port: mail.port,
         secure: mail.secure,
      },
      mail.user,
      mail.password,
      DATABASE
   )
}

/**
 * The account to try, in priority order:
 *   1. exactly what the operator typed (password included),
 *   2. the typed address with the *sealed* password — only when the username
 *      matches, so one operator's secret is never tested against another
 *      operator's account,
 *   3. the stored configuration,
 *   4. the `MAIL_SMTP_*` environment fallback.
 */
async function configurationToTest(
   mail: MailConfigInput | undefined
): Promise<MailConfiguration | null> {
   const stored = await storedMailSetting()

   if (mail) {
      const parsed = mailConfigSchema.parse(mail)
      const typed = typedConfiguration(parsed)
      if (typed) return typed

      if (stored?.user === parsed.user && isMailPasswordConfigured(stored)) {
         const sealed = databaseMailConfiguration({
            ...stored,
            service: parsed.service ?? stored.service,
            host: parsed.host ?? stored.host,
            port: parsed.port ?? stored.port,
            secure: parsed.secure,
         })

         if (sealed) return sealed
      }

      return null
   }

   return databaseMailConfiguration(stored) ?? environmentMailConfiguration()
}

function failureResponse(
   message: string,
   delivered: false,
   status: number,
   extra: Record<string, unknown> = {}
) {
   return NextResponse.json(
      { status: FAIL, message, delivered, ...extra },
      { status }
   )
}

/**
 * The refusal a finished (or unreachable) deployment gets, or `null` when the
 * wizard may proceed. Checked independently of the proxy: a completed
 * installation must never be usable to probe SMTP settings.
 */
async function installationRefusal(): Promise<Response | null> {
   const state = await readInstallationState()

   if (isInstalled(state)) {
      return failureResponse(ALREADY_INSTALLED_2, false, HTTP_CONFLICT_STATUS)
   }

   if (state.status === UNAVAILABLE) {
      return NextResponse.json(
         {
            status: ERROR,
            message: INSTALL_UNAVAILABLE_2,
            reason: state.reason,
            delivered: false,
         },
         { status: 503 }
      )
   }

   return null
}

/** Field-level SMTP validation, including "is there a sealed password already". */
async function mailProblemResponse(
   mail: MailConfigInput
): Promise<Response | null> {
   const problem = mailInputProblem(mail, {
      sealedPasswordAvailable: await sealedPasswordAvailableFor(
         mail.user.trim()
      ),
   })

   if (!problem) return null

   return failureResponse(problem.message, false, HTTP_BAD_REQUEST_STATUS, {
      field: problem.field,
   })
}

/**
 * Everything the route can throw, mapped to the one answer each deserves.
 *
 * A body that is not JSON is a client error, not a server fault; a missing
 * encryption key means the deployment cannot seal the password it was just
 * given, which is a configuration problem for the operator, not a crash.
 */
function failureFromError(error: unknown): Response {
   if (error instanceof SyntaxError) {
      return failureResponse(INVALID_JSON_2, false, HTTP_BAD_REQUEST_STATUS)
   }

   if (error instanceof ZodError) {
      return getErrorResponse(HTTP_BAD_REQUEST_STATUS, INVALID_INPUT_2, error)
   }

   if (
      error instanceof Error &&
      error.message.includes(APP_SETTINGS_ENCRYPTION_KEY_2)
   ) {
      return NextResponse.json(
         {
            status: ERROR,
            message: APP_SETTINGS_ENCRYPTION_KEY_REQUIRED_2,
            delivered: false,
         },
         { status: 503 }
      )
   }

   console.error(INSTALL_TEST_EMAIL_2, error)
   return getErrorResponse(HTTP_INTERNAL_ERROR_STATUS, MAIL_TEST_FAILED_2)
}

/**
 * `POST /api/install/test-email`
 *
 * Sends a real message and reports the real result. The wizard does not unlock
 * the next step unless this answers `delivered: true`; there is no
 * "assume it worked" path, because a store that cannot deliver an OTP cannot
 * let its operator sign in either.
 *
 * Public by necessity (there is no account before installation) and therefore
 * rate-limited per IP and validated field by field.
 */
async function POSTImpl(req: NextRequest) {
   const limited = await installRateLimit(
      req,
      TEST_EMAIL,
      INSTALL_TEST_EMAIL_POLICY
   )
   if (limited) return limited

   try {
      const refusal = await installationRefusal()
      if (refusal) return refusal

      const body = bodySchema.parse(await req.json())

      if (!isEmailValid(body.to)) {
         return failureResponse(INVALID_EMAIL_2, false, HTTP_BAD_REQUEST_STATUS)
      }

      if (body.mail) {
         const problem = await mailProblemResponse(body.mail)
         if (problem) return problem
      }

      const configuration = await configurationToTest(body.mail)

      if (!configuration) {
         return failureResponse(
            MAIL_SMTP_CREDENTIALS_NOT_CONFIGURED_2,
            false,
            HTTP_BAD_REQUEST_STATUS
         )
      }

      const formatPApiTInstallTestMailBodyP = () => {
         const formatted = `<p>${apiT(INSTALL_TEST_MAIL_BODY)}</p>` as const
         return formatted
      }
      const result: MailDeliveryResult = await deliverTestMail({
         configuration,
         from: config.name,
         to: body.to,
         subject: apiT(INSTALL_TEST_MAIL_SUBJECT),
         html: formatPApiTInstallTestMailBodyP(),
      })

      return NextResponse.json(
         {
            status: result.ok ? SUCCESS : FAIL,
            delivered: result.ok,
            message: result.ok ? MAIL_SENT_2 : result.error,
            source: result.source,
            responseCode: result.responseCode,
         },
         { status: result.ok ? HTTP_OK_STATUS : LIMIT_502 }
      )
   } catch (error) {
      return failureFromError(error)
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
