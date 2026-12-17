import { mediaUrlSchema } from '@/lib/media-url'
import { z } from 'zod'

export const CONTENT_ICONS = [
   'none',
   'home',
   'grid',
   'bag',
   'user',
   'phone',
   'mail',
   'info',
   'help',
   'truck',
   'gift',
   'sparkles',
   'watch',
   'shirt',
   'headphones',
   'laptop',
   'cable',
   'zap',
   'instagram',
   'link',
] as const
export type ContentIconName = (typeof CONTENT_ICONS)[number]
export function isSafeContentLink(value: string) {
   if (/[\s\\\u007F]/u.test(value)) return false
   if (value.startsWith('/')) return !value.startsWith('//')
   try {
      const url = new URL(value)
      return (
         value.startsWith('https://') &&
         Boolean(url.hostname) &&
         url.protocol === 'https:' &&
         !url.username &&
         !url.password
      )
   } catch {
      return false
   }
}
export const contentLinkSchema = z
   .string()
   .trim()
   .min(1)
   .max(1000)
   .refine(isSafeContentLink, 'UNSAFE_LINK')
const optionalText = (max: number) => z.string().trim().max(max)
const dateSchema = z.iso.datetime({ offset: true }).nullable()
export const contentMenuItemSchema = z
   .object({
      id: z.string().regex(/^[a-z0-9-]{1,64}$/),
      label: z.string().trim().min(1).max(80),
      href: contentLinkSchema,
      icon: z.enum(CONTENT_ICONS),
      visible: z.boolean(),
      sortOrder: z.number().int().min(0).max(100_000),
      group: optionalText(80),
      action: z.enum(['link', 'categories', 'cart', 'account']),
   })
   .strict()
export const contentSchema = z
   .object({
      announcement: z
         .object({
            enabled: z.boolean(),
            text: optionalText(300),
            href: contentLinkSchema,
            startsAt: dateSchema,
            endsAt: dateSchema,
         })
         .strict()
         .superRefine((value, ctx) => {
            if (value.enabled && !value.text)
               ctx.addIssue({
                  code: 'custom',
                  message: 'ANNOUNCEMENT_TEXT_REQUIRED',
               })
            if (
               value.startsAt &&
               value.endsAt &&
               Date.parse(value.startsAt) >= Date.parse(value.endsAt)
            )
               ctx.addIssue({ code: 'custom', message: 'INVALID_SCHEDULE' })
         }),
      menus: z
         .object({
            header: z.array(contentMenuItemSchema).max(30),
            drawer: z.array(contentMenuItemSchema).max(30),
            bottom: z.array(contentMenuItemSchema).max(6),
            footer: z.array(contentMenuItemSchema).max(60),
         })
         .strict(),
      contact: z
         .object({
            email: z.union([z.literal(''), z.email()]),
            phone: z.union([z.literal(''), z.string().regex(/^\+?\d{7,15}$/)]),
            hours: optionalText(200),
            address: optionalText(500),
         })
         .strict(),
      socials: z
         .array(
            z
               .object({
                  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
                  label: z.string().trim().min(1).max(80),
                  href: contentLinkSchema,
                  icon: z.enum(CONTENT_ICONS),
               })
               .strict()
         )
         .max(12),
      trust: z
         .array(
            z
               .object({
                  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
                  label: z.string().trim().min(1).max(100),
                  href: contentLinkSchema,
                  image: mediaUrlSchema,
               })
               .strict()
         )
         .max(8),
      categoryIcons: z
         .record(z.string().min(1).max(191), z.enum(CONTENT_ICONS))
         .refine(
            (value) => Object.keys(value).length <= 200,
            'TOO_MANY_CATEGORY_ICONS'
         ),
   })
   .strict()
   .superRefine((value, ctx) => {
      for (const [region, items] of Object.entries(value.menus)) {
         if (new Set(items.map((item) => item.id)).size !== items.length)
            ctx.addIssue({
               code: 'custom',
               path: ['menus', region],
               message: 'DUPLICATE_ID',
            })
         if (
            region !== 'bottom' &&
            items.some((item) => item.action !== 'link')
         )
            ctx.addIssue({
               code: 'custom',
               path: ['menus', region],
               message: 'ACTION_ONLY_IN_BOTTOM_NAV',
            })
      }
      const requiredActions = ['categories', 'cart', 'account'] as const
      for (const action of requiredActions) {
         const matches = value.menus.bottom.filter(
            (item) => item.action === action
         )
         if (matches.length !== 1 || !matches[0]?.visible)
            ctx.addIssue({
               code: 'custom',
               path: ['menus', 'bottom'],
               message: `REQUIRED_BOTTOM_ACTION_${action.toUpperCase()}`,
            })
      }
      for (const region of ['socials', 'trust'] as const)
         if (
            new Set(value[region].map((item) => item.id)).size !==
            value[region].length
         )
            ctx.addIssue({
               code: 'custom',
               path: [region],
               message: 'DUPLICATE_ID',
            })
   })
export type StorefrontContent = z.infer<typeof contentSchema>
export type ContentMenuItem = z.infer<typeof contentMenuItemSchema>
export type ContentRegion = keyof StorefrontContent['menus']
export interface ContentDocument {
   revision: string
   content: StorefrontContent
}
const links = (
   values: [string, string, ContentIconName][]
): ContentMenuItem[] =>
   values.map(([label, href, icon], index) => ({
      id: `link-${index}`,
      label,
      href,
      icon,
      visible: true,
      sortOrder: index,
      group: '',
      action: 'link',
   }))
export const defaultContent: StorefrontContent = {
   announcement: {
      enabled: false,
      text: '',
      href: '/products',
      startsAt: null,
      endsAt: null,
   },
   menus: {
      header: links([
         ['شگفت‌انگیزها', '/#amazing-offers', 'zap'],
         ['همه محصولات', '/products', 'none'],
         ['بلاگ', '/blog', 'none'],
         ['درباره ما', '/about', 'none'],
         ['تماس با ما', '/contact', 'none'],
      ]),
      drawer: links([
         ['خانه', '/', 'home'],
         ['همه محصولات', '/products', 'bag'],
         ['درباره ما', '/about', 'info'],
         ['تماس با ما', '/contact', 'phone'],
         ['پرسش‌های متداول', '/faq', 'help'],
      ]),
      bottom: links([
         ['خانه', '/', 'home'],
         ['دسته‌بندی', '/products', 'grid'],
         ['سبد خرید', '/cart', 'bag'],
         ['حساب من', '/profile', 'user'],
      ]).map((item, index) => ({
         ...item,
         action: (['link', 'categories', 'cart', 'account'] as const)[index],
      })),
      footer: links([
         ['پرسش‌های متداول', '/faq', 'help'],
         ['شرایط استفاده', '/terms', 'info'],
         ['ارسال سفارش', '/shipping', 'truck'],
         ['بازگشت کالا', '/returns', 'bag'],
         ['حریم خصوصی', '/privacy', 'info'],
         ['درباره ما', '/about', 'info'],
         ['تماس با ما', '/contact', 'phone'],
         ['بلاگ', '/blog', 'none'],
         ['پیگیری سفارش', '/profile/orders', 'truck'],
         ['پشتیبانی', '/profile/tickets', 'help'],
      ]),
   },
   contact: { email: '', phone: '', hours: '', address: '' },
   socials: [],
   trust: [],
   categoryIcons: {},
}
export function visibleMenu(content: StorefrontContent, region: ContentRegion) {
   return content.menus[region]
      .filter((item) => item.visible)
      .toSorted((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
}
export function announcementVisible(content: StorefrontContent, now: number) {
   const value = content.announcement
   return (
      value.enabled &&
      Boolean(value.text) &&
      (!value.startsAt || now >= Date.parse(value.startsAt)) &&
      (!value.endsAt || now < Date.parse(value.endsAt))
   )
}
