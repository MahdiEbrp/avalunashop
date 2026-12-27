import { normalizeIranianMobile } from '@/lib/address'
import { toLatinDigits } from '@/lib/digits'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import {
   INVALID_USERNAME_MESSAGE,
   USERNAME_PATTERN,
   normalizeUsername,
} from '@/lib/username'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { z } from 'zod'

const Z_STRING_TRIM_MAX_RUNTIME_120 = 120
const HTTP_OK_STATUS = 200
const CUSTOM = 'custom' as const
const EMAIL = 'email' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.lib_admin_user_contact' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The contact rules for an admin-created or admin-edited account.
 *
 * The bug this file exists to fix: both the form and the route required *all
 * three* of name, email and phone. A customer who gave only a phone number —
 * which is the common case at this store, since sign-in is by OTP — could not
 * be saved at all. The form refused first (`email.min(1)`), and if it had not,
 * `z.email()` in the route would have.
 *
 * So the rule is "at least one way to reach them", expressed once:
 *
 * - `email` is optional but must be an email if present.
 * - `phone` is optional but must be a mobile number if present.
 * - `username` is optional but must follow the customer username rules.
 * - the object requires at least one of the three, via `superRefine` so the
 *   message attaches to the right field instead of to the object.
 *
 * Both sides import from here. A form-level copy of this rule would drift from
 * the API's copy the first time someone relaxed one of them, and the drift
 * shows up as "the form accepted it and the server rejected it", which is the
 * worst of both.
 */

/** An empty string from a form input means "not provided". */
const blankToUndefined = (value: unknown) =>
   typeof value === 'string' && value.trim() === '' ? undefined : value

/** Latin digits and a normalised Iranian mobile, or the original text. */
const cleanPhone = (value: unknown) => {
   if (typeof value !== 'string') return value
   /* `normalizeIranianMobile` returns `''` for something that is not a mobile,
      which would read as "not provided" — so an invalid number has to stay
      visible to the validator rather than vanish into `undefined`. */
   const latin = toLatinDigits(value.trim())
   if (latin === '') return
   const normalised = normalizeIranianMobile(latin)
   return normalised || latin
}

export const contactSchema = z
   .object({
      name: z
         .preprocess(
            blankToUndefined,
            z
               .string()
               .trim()
               .max(Z_STRING_TRIM_MAX_RUNTIME_120, runtimeT('maxLine48'))
         )
         .optional(),
      email: z.preprocess(
         blankToUndefined,
         z.email(runtimeT('emailLine53')).max(HTTP_OK_STATUS).optional()
      ),
      phone: z.preprocess(
         cleanPhone,
         z
            .string()
            .regex(/^09\d{9}$/, runtimeT('z_string_regexLine59'))
            .optional()
      ),
      /* The customer username door: normalised before it is judged, so the
         form and the API store the one spelling the unique index sees. */
      username: z.preprocess(
         (value) =>
            typeof value === 'string' && value.trim() !== ''
               ? normalizeUsername(value)
               : undefined,
         z.string().regex(USERNAME_PATTERN, INVALID_USERNAME_MESSAGE).optional()
      ),
   })
   .superRefine((value, context) => {
      if (!value.email && !value.phone && !value.username) {
         /* Attached to `email` rather than the object: a form can render a
            message under a field, not under the whole form. */
         context.addIssue({
            code: CUSTOM,
            path: [EMAIL],
            message: runtimeT('messageLine70'),
         })
      }
   })

export type ContactInput = z.input<typeof contactSchema>
