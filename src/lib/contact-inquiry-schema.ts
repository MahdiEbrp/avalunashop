import { z } from 'zod'

const optionalContact = z
   .string()
   .trim()
   .max(254)
   .transform((value) => value || null)

export const contactInquirySchema = z
   .object({
      name: z.string().trim().min(2).max(120),
      email: optionalContact.pipe(z.email().max(254).nullable()),
      phone: z
         .string()
         .trim()
         .max(20)
         .transform((value) => value || null)
         .pipe(
            z
               .string()
               .regex(/^\+?[\d\s()-]{7,20}$/)
               .nullable()
         ),
      subject: z.string().trim().min(3).max(160),
      message: z.string().trim().min(10).max(5000),
      website: z.string().max(200).optional(),
   })
   .refine((value) => value.email || value.phone, {
      path: ['email'],
      message: 'CONTACT_REQUIRED',
   })

export type ContactInquiryInput = z.infer<typeof contactInquirySchema>
