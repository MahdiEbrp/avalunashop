import { z } from 'zod'

const MAX_CONTACT_ADDRESS_LENGTH = 254
const MIN_NAME_2 = 2
const MAX_NAME_120 = 120
const MAX_CONTACT_PHONE_LENGTH = 20
const MIN_SUBJECT_3 = 3
const MAX_SUBJECT_160 = 160
const MIN_MESSAGE_10 = 10
const MAX_MESSAGE_5000 = 5000
const MAX_WEBSITE_200 = 200
const CONTRACT_EMAIL = 'email' as const
const CODE_CONTACT_REQUIRED = 'CONTACT_REQUIRED' as const

const optionalContact = z
   .string()
   .trim()
   .max(MAX_CONTACT_ADDRESS_LENGTH)
   .transform((value) => value || null)

export const contactInquirySchema = z
   .object({
      name: z.string().trim().min(MIN_NAME_2).max(MAX_NAME_120),
      email: optionalContact.pipe(
         z.email().max(MAX_CONTACT_ADDRESS_LENGTH).nullable()
      ),
      phone: z
         .string()
         .trim()
         .max(MAX_CONTACT_PHONE_LENGTH)
         .transform((value) => value || null)
         .pipe(
            z
               .string()
               .regex(/^\+?[\d\s()-]{7,20}$/)
               .nullable()
         ),
      subject: z.string().trim().min(MIN_SUBJECT_3).max(MAX_SUBJECT_160),
      message: z.string().trim().min(MIN_MESSAGE_10).max(MAX_MESSAGE_5000),
      website: z.string().max(MAX_WEBSITE_200).optional(),
   })
   .refine((value) => value.email || value.phone, {
      path: [CONTRACT_EMAIL],
      message: CODE_CONTACT_REQUIRED,
   })

export type ContactInquiryInput = z.infer<typeof contactInquirySchema>
