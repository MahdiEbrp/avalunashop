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
export const HOME_SECTION_IDS = [
   'hero',
   'shortcuts',
   'offers',
   'discounted',
   'promos',
   'categories',
   'newArrivals',
   'brands',
   'magazine',
   'seo',
] as const
export type HomeSectionId = (typeof HOME_SECTION_IDS)[number]
const homeSectionSchema = z
   .object({
      id: z.enum(HOME_SECTION_IDS),
      visible: z.boolean(),
      sortOrder: z.number().int().min(0).max(100_000),
      heading: optionalText(120),
      description: optionalText(1000),
      href: contentLinkSchema.nullable(),
      linkLabel: optionalText(80),
   })
   .strict()
const pageSectionSchema = z
   .object({
      id: z.string().regex(/^[a-z0-9-]{1,64}$/),
      heading: z.string().trim().min(1).max(160),
      body: z.string().trim().min(1).max(10_000),
      group: optionalText(100),
   })
   .strict()
export const editablePageSchema = z
   .object({
      title: z.string().trim().min(1).max(160),
      intro: z.string().trim().max(1000),
      updatedAt: z.iso.datetime({ offset: true }).nullable(),
      sections: z.array(pageSectionSchema).min(1).max(40),
   })
   .strict()
export const EDITABLE_PAGE_IDS = [
   'about',
   'faq',
   'terms',
   'shipping',
   'returns',
   'privacy',
   'contact',
] as const
export type EditablePageId = (typeof EDITABLE_PAGE_IDS)[number]
const defaultHomeSections = HOME_SECTION_IDS.map((id, sortOrder) => ({
   id,
   visible: true,
   sortOrder,
   heading: '',
   description: '',
   href: null,
   linkLabel: '',
}))
export const footerGroupSchema = z
   .object({
      id: z.string().regex(/^[a-z0-9-]{1,32}$/),
      title: z.string().trim().min(1).max(40),
      sortOrder: z.number().int().min(0).max(1000),
      visible: z.boolean(),
   })
   .strict()
export type FooterGroup = z.infer<typeof footerGroupSchema>
export const DEFAULT_FOOTER_GROUPS: FooterGroup[] = [
   { id: 'support', title: 'خدمات مشتریان', sortOrder: 0, visible: true },
   { id: 'guide', title: 'راهنمای خرید', sortOrder: 1, visible: true },
   { id: 'about', title: 'درباره ما', sortOrder: 2, visible: true },
]
export const DEFAULT_FOOTER_LINK_GROUP_BY_HREF: Readonly<
   Record<string, string>
> = {
   '/faq': 'support',
   '/profile/orders': 'support',
   '/profile/tickets': 'support',
   '/shipping': 'guide',
   '/returns': 'guide',
   '/terms': 'guide',
   '/privacy': 'guide',
   '/about': 'about',
   '/contact': 'about',
   '/blog': 'about',
}
export const contentSchema = z
   .object({
      homepage: z
         .object({
            sections: z
               .array(homeSectionSchema)
               .length(HOME_SECTION_IDS.length),
         })
         .strict()
         .default({ sections: defaultHomeSections }),
      pages: z
         .partialRecord(z.enum(EDITABLE_PAGE_IDS), editablePageSchema)
         .default({}),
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
      footerGroups: z
         .array(footerGroupSchema)
         .max(6)
         .default(DEFAULT_FOOTER_GROUPS),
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
      for (const issue of contentStructureIssues(
         value.homepage.sections,
         value.pages
      ))
         ctx.addIssue({ code: 'custom', ...issue })
      if (
         new Set(value.footerGroups.map((group) => group.id)).size !==
         value.footerGroups.length
      )
         ctx.addIssue({
            code: 'custom',
            path: ['footerGroups'],
            message: 'DUPLICATE_ID',
         })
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
export type StorefrontHomeSection = z.infer<typeof homeSectionSchema>
export type EditablePage = z.infer<typeof editablePageSchema>
export type EditablePageSection = z.infer<typeof pageSectionSchema>
export type ContentMenuItem = z.infer<typeof contentMenuItemSchema>
export type ContentRegion = keyof StorefrontContent['menus']

function contentStructureIssues(
   homeSections: StorefrontHomeSection[],
   pages: Partial<Record<EditablePageId, EditablePage>>
): { path: (string | number)[]; message: string }[] {
   const issues: { path: (string | number)[]; message: string }[] = []
   if (
      new Set(homeSections.map((section) => section.id)).size !==
      HOME_SECTION_IDS.length
   )
      issues.push({
         path: ['homepage', 'sections'],
         message: 'INVALID_HOME_SECTION_SET',
      })
   if (
      new Set(homeSections.map((section) => section.sortOrder)).size !==
      homeSections.length
   )
      issues.push({
         path: ['homepage', 'sections'],
         message: 'DUPLICATE_HOME_SECTION_ORDER',
      })
   for (const [pageId, page] of Object.entries(pages)) {
      if (
         page &&
         new Set(page.sections.map((section) => section.id)).size !==
            page.sections.length
      )
         issues.push({
            path: ['pages', pageId, 'sections'],
            message: 'DUPLICATE_PAGE_SECTION_ID',
         })
   }
   return issues
}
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
   homepage: { sections: defaultHomeSections },
   pages: {},
   announcement: {
      enabled: false,
      text: '',
      href: '/products',
      startsAt: null,
      endsAt: null,
   },
   footerGroups: DEFAULT_FOOTER_GROUPS,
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
      ]).map((item) => ({
         ...item,
         group: DEFAULT_FOOTER_LINK_GROUP_BY_HREF[item.href] ?? '',
      })),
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
