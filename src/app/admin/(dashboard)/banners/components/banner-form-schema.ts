import * as z from 'zod'

const MAX_LABEL_120 = 120
const MAX_LINK_URL_300 = 300
const MAX_SORT_ORDER_100000 = 100_000
const MAX_CATEGORY_IDS_50 = 50

export const bannerFormSchema = z.object({
   label: z.string().trim().min(1).max(MAX_LABEL_120),
   image: z.string().min(1),
   mobileImage: z.string().optional().nullable(),
   linkUrl: z.string().trim().max(MAX_LINK_URL_300).optional().nullable(),
   isActive: z.boolean().default(true),
   sortOrder: z.coerce
      .number()
      .int()
      .min(0)
      .max(MAX_SORT_ORDER_100000)
      .default(0),
   categoryIds: z.array(z.string().min(1)).max(MAX_CATEGORY_IDS_50).default([]),
})

export type BannerFormValues = z.infer<typeof bannerFormSchema>
