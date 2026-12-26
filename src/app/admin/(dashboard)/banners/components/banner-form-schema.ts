import { BANNER_PLACEMENTS } from '@/lib/banners'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import * as z from 'zod'

const MAX_LABEL_120 = 120
const MAX_SUBTITLE_200 = 200
const MAX_CTA_60 = 60
const MAX_LINK_URL_300 = 300
const MAX_SORT_ORDER_100000 = 100_000
const MAX_CATEGORY_IDS_50 = 50
const ADMIN_BANNERS_NAMESPACE = 'adminBanners' as const
const HERO_PLACEMENT = 'HERO' as const

const t = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: ADMIN_BANNERS_NAMESPACE,
})

export const bannerWizardSteps = [
   'content',
   'images',
   'display',
   'review',
] as const
export type BannerWizardStep = (typeof bannerWizardSteps)[number]

/** Fields each step validates before «بعدی» lets the operator through. */
export const bannerStepFields: Record<
   BannerWizardStep,
   readonly (keyof BannerFormValues)[]
> = {
   content: ['label', 'subtitle', 'ctaLabel', 'altText', 'linkUrl'],
   images: ['image', 'mobileImage'],
   display: [
      'placement',
      'categoryIds',
      'sortOrder',
      'isActive',
      'startsAt',
      'endsAt',
   ],
   review: [],
}

export const bannerFormSchema = z
   .object({
      label: z
         .string()
         .trim()
         .min(1, t('labelRequired'))
         .max(MAX_LABEL_120, t('labelTooLong')),
      subtitle: z.string().trim().max(MAX_SUBTITLE_200).optional().nullable(),
      ctaLabel: z.string().trim().max(MAX_CTA_60).optional().nullable(),
      altText: z.string().trim().max(MAX_SUBTITLE_200).optional().nullable(),
      image: z.string().min(1, t('imageRequired')),
      mobileImage: z.string().optional().nullable(),
      linkUrl: z.string().trim().max(MAX_LINK_URL_300).optional().nullable(),
      placement: z.enum(BANNER_PLACEMENTS).default(HERO_PLACEMENT),
      /* Gregorian ISO days (yyyy-mm-dd) from the Jalali picker; the API
         stores instants, so submit expands them to day bounds. */
      startsAt: z.string().optional().nullable(),
      endsAt: z.string().optional().nullable(),
      isActive: z.boolean().default(true),
      sortOrder: z.coerce
         .number()
         .int()
         .min(0)
         .max(MAX_SORT_ORDER_100000)
         .default(0),
      categoryIds: z
         .array(z.string().min(1))
         .max(MAX_CATEGORY_IDS_50)
         .default([]),
   })
   .refine(
      (value) =>
         !value.startsAt || !value.endsAt || value.endsAt >= value.startsAt,
      { message: t('scheduleInvalid'), path: ['endsAt'] }
   )

export type BannerFormValues = z.infer<typeof bannerFormSchema>
