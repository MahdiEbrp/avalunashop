import { type ContentIconName, isValidIconValue } from '@/lib/icon-value'
import { mediaUrlSchema } from '@/lib/media-url'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { z } from 'zod'

const ROOT_PATH = '/' as const
const VALUE_ = '//' as const
const HTTPS = 'https://' as const
const HTTPS_2 = 'https:' as const
const MILLISECONDS_PER_SECOND = 1000
const UNSAFE_LINK_2 = 'UNSAFE_LINK' as const
const LABEL_Z_STRING_TRIM_MIN_M_80 = 80
const SORT_ORDER_Z_NUMBER_INT_M_100000 = 100_000
const LINK = 'link' as const
const CATEGORIES = 'categories' as const
const CART = 'cart' as const
const ACCOUNT = 'account' as const
const HEADING_OPTIONAL_TEXT_120 = 120
const HEADING_Z_STRING_TRIM_MIN_160 = 160
const BODY_Z_STRING_TRIM_MIN_MA_10000 = 10_000
const PERCENT_SCALE = 100
const SECTIONS_Z_ARRAY_PAGE_SEC_40 = 40
const TEXT_OPTIONAL_TEXT_300 = 300
const CUSTOM = 'custom' as const
const ANNOUNCEMENT_TEXT_REQUIRED_2 = 'ANNOUNCEMENT_TEXT_REQUIRED' as const
const APP_BANNER_URL_REQUIRED = 'APP_BANNER_URL_REQUIRED' as const
const INVALID_SCHEDULE_2 = 'INVALID_SCHEDULE' as const
const HEADER_Z_ARRAY_CONTENT_ME_30 = 30
const BOTTOM_Z_ARRAY_CONTENT_ME_6 = 6
const FOOTER_Z_ARRAY_CONTENT_ME_60 = 60
const HTTP_OK_STATUS = 200
const HTTP_INTERNAL_ERROR_STATUS = 500
const MAX_12 = 12
const MAX_8 = 8
const RECORD_Z_STRING_MIN_MAX_Z_191 = 191
const TOO_MANY_CATEGORY_ICONS_2 = 'TOO_MANY_CATEGORY_ICONS' as const
const FOOTER_GROUPS = 'footerGroups' as const
const DUPLICATE_ID_2 = 'DUPLICATE_ID' as const
const MENUS = 'menus' as const
const BOTTOM = 'bottom' as const
const ACTION_ONLY_IN_BOTTOM_NAV_2 = 'ACTION_ONLY_IN_BOTTOM_NAV' as const
const SOCIALS = 'socials' as const
const TRUST = 'trust' as const
const HOMEPAGE = 'homepage' as const
const SECTIONS = 'sections' as const
const INVALID_HOME_SECTION_SET_2 = 'INVALID_HOME_SECTION_SET' as const
const DUPLICATE_HOME_SECTION_ORDER_2 = 'DUPLICATE_HOME_SECTION_ORDER' as const
const PAGES = 'pages' as const
const DUPLICATE_PAGE_SECTION_ID_2 = 'DUPLICATE_PAGE_SECTION_ID' as const
const AMAZING_OFFERS = '/#amazing-offers' as const
const STRING_RUNTIME_T_MESSAGE_LINE36 = 'zap' as const
const PRODUCTS = '/products' as const
const NONE = 'none' as const
const BLOG = '/blog' as const
const ABOUT = '/about' as const
const CONTACT = '/contact' as const
const HOME = 'home' as const
const STRING_RUNTIME_T_MESSAGE_LINE36_2 = 'bag' as const
const INFO = 'info' as const
const PHONE = 'phone' as const
const STRING_RUNTIME_T_MESSAGE_LINE37 = '/faq' as const
const HELP = 'help' as const
const GRID = 'grid' as const
const CART_2 = '/cart' as const
const PROFILE = '/profile' as const
const USER = 'user' as const
const TERMS = '/terms' as const
const SHIPPING = '/shipping' as const
const TRUCK = 'truck' as const
const RETURNS = '/returns' as const
const PRIVACY = '/privacy' as const
const PROFILE_ORDERS = '/profile/orders' as const
const PROFILE_TICKETS = '/profile/tickets' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.lib_content_schema' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export { CONTENT_ICONS, type ContentIconName } from '@/lib/icon-value'
/** Legacy curated name, `lucide:<name>`, or `custom:<id>` (icon-value.ts). */
export const contentIconSchema = z.custom<ContentIconName>(
   (value) => typeof value === 'string' && isValidIconValue(value),
   'INVALID_ICON'
)
export function isSafeContentLink(value: string) {
   if (/[\s\\\u007F]/u.test(value)) return false
   if (value.startsWith(ROOT_PATH)) return !value.startsWith(VALUE_)
   try {
      const url = new URL(value)
      return (
         value.startsWith(HTTPS) &&
         Boolean(url.hostname) &&
         url.protocol === HTTPS_2 &&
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
   .max(MILLISECONDS_PER_SECOND)
   .refine(isSafeContentLink, UNSAFE_LINK_2)
const optionalText = (max: number) => z.string().trim().max(max)
/* App-store links are external by definition: HTTPS only, never an internal
   path (the old banner linked to /install, the shop setup wizard). */
const optionalStoreUrl = z.union([
   z.literal(''),
   contentLinkSchema.refine((value) => value.startsWith(HTTPS), UNSAFE_LINK_2),
])
export const DEFAULT_APP_BANNER = {
   enabled: false,
   title: '',
   subtitle: '',
   androidUrl: '',
   iosUrl: '',
}
const dateSchema = z.iso.datetime({ offset: true }).nullable()
export const contentMenuItemSchema = z
   .object({
      id: z.string().regex(/^[a-z0-9-]{1,64}$/),
      label: z.string().trim().min(1).max(LABEL_Z_STRING_TRIM_MIN_M_80),
      href: contentLinkSchema,
      icon: contentIconSchema,
      visible: z.boolean(),
      sortOrder: z.number().int().min(0).max(SORT_ORDER_Z_NUMBER_INT_M_100000),
      group: optionalText(LABEL_Z_STRING_TRIM_MIN_M_80),
      action: z.enum([LINK, CATEGORIES, CART, ACCOUNT]),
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
      sortOrder: z.number().int().min(0).max(SORT_ORDER_Z_NUMBER_INT_M_100000),
      heading: optionalText(HEADING_OPTIONAL_TEXT_120),
      description: optionalText(MILLISECONDS_PER_SECOND),
      href: contentLinkSchema.nullable(),
      linkLabel: optionalText(LABEL_Z_STRING_TRIM_MIN_M_80),
   })
   .strict()
const pageSectionSchema = z
   .object({
      id: z.string().regex(/^[a-z0-9-]{1,64}$/),
      heading: z.string().trim().min(1).max(HEADING_Z_STRING_TRIM_MIN_160),
      body: z.string().trim().min(1).max(BODY_Z_STRING_TRIM_MIN_MA_10000),
      group: optionalText(PERCENT_SCALE),
   })
   .strict()
export const editablePageSchema = z
   .object({
      title: z.string().trim().min(1).max(HEADING_Z_STRING_TRIM_MIN_160),
      intro: z.string().trim().max(MILLISECONDS_PER_SECOND),
      updatedAt: z.iso.datetime({ offset: true }).nullable(),
      sections: z
         .array(pageSectionSchema)
         .min(1)
         .max(SECTIONS_Z_ARRAY_PAGE_SEC_40),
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
      title: z.string().trim().min(1).max(SECTIONS_Z_ARRAY_PAGE_SEC_40),
      sortOrder: z.number().int().min(0).max(MILLISECONDS_PER_SECOND),
      visible: z.boolean(),
   })
   .strict()
export type FooterGroup = z.infer<typeof footerGroupSchema>
export const DEFAULT_FOOTER_GROUPS: FooterGroup[] = [
   {
      id: 'support',
      title: runtimeT('titleLine132'),
      sortOrder: 0,
      visible: true,
   },
   {
      id: 'guide',
      title: runtimeT('titleLine133'),
      sortOrder: 1,
      visible: true,
   },
   {
      id: 'about',
      title: runtimeT('titleLine134'),
      sortOrder: 2,
      visible: true,
   },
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
            text: optionalText(TEXT_OPTIONAL_TEXT_300),
            href: contentLinkSchema,
            startsAt: dateSchema,
            endsAt: dateSchema,
         })
         .strict()
         .superRefine((value, ctx) => {
            if (value.enabled && !value.text)
               ctx.addIssue({
                  code: CUSTOM,
                  message: ANNOUNCEMENT_TEXT_REQUIRED_2,
               })
            if (
               value.startsAt &&
               value.endsAt &&
               Date.parse(value.startsAt) >= Date.parse(value.endsAt)
            )
               ctx.addIssue({ code: CUSTOM, message: INVALID_SCHEDULE_2 })
         }),
      /* Mobile «install the app» bar. Defaulted so documents saved before
         this field existed still parse; off until the admin enables it AND
         configures a real store link — there is no app to promote until
         then, so the storefront must not invent one. */
      appBanner: z
         .object({
            enabled: z.boolean(),
            title: optionalText(LABEL_Z_STRING_TRIM_MIN_M_80),
            subtitle: optionalText(HEADING_Z_STRING_TRIM_MIN_160),
            androidUrl: optionalStoreUrl,
            iosUrl: optionalStoreUrl,
         })
         .strict()
         .superRefine((value, ctx) => {
            if (value.enabled && !value.androidUrl && !value.iosUrl)
               ctx.addIssue({
                  code: CUSTOM,
                  message: APP_BANNER_URL_REQUIRED,
               })
         })
         .default(DEFAULT_APP_BANNER),
      menus: z
         .object({
            header: z
               .array(contentMenuItemSchema)
               .max(HEADER_Z_ARRAY_CONTENT_ME_30),
            drawer: z
               .array(contentMenuItemSchema)
               .max(HEADER_Z_ARRAY_CONTENT_ME_30),
            bottom: z
               .array(contentMenuItemSchema)
               .max(BOTTOM_Z_ARRAY_CONTENT_ME_6),
            footer: z
               .array(contentMenuItemSchema)
               .max(FOOTER_Z_ARRAY_CONTENT_ME_60),
         })
         .strict(),
      footerGroups: z
         .array(footerGroupSchema)
         .max(BOTTOM_Z_ARRAY_CONTENT_ME_6)
         .default(DEFAULT_FOOTER_GROUPS),
      contact: z
         .object({
            email: z.union([z.literal(''), z.email()]),
            phone: z.union([z.literal(''), z.string().regex(/^\+?\d{7,15}$/)]),
            hours: optionalText(HTTP_OK_STATUS),
            address: optionalText(HTTP_INTERNAL_ERROR_STATUS),
         })
         .strict(),
      socials: z
         .array(
            z
               .object({
                  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
                  label: z
                     .string()
                     .trim()
                     .min(1)
                     .max(LABEL_Z_STRING_TRIM_MIN_M_80),
                  href: contentLinkSchema,
                  icon: contentIconSchema,
               })
               .strict()
         )
         .max(MAX_12),
      trust: z
         .array(
            z
               .object({
                  id: z.string().regex(/^[a-z0-9-]{1,64}$/),
                  label: z.string().trim().min(1).max(PERCENT_SCALE),
                  href: contentLinkSchema,
                  image: mediaUrlSchema,
               })
               .strict()
         )
         .max(MAX_8),
      categoryIcons: z
         .record(
            z.string().min(1).max(RECORD_Z_STRING_MIN_MAX_Z_191),
            contentIconSchema
         )
         .refine(
            (value) => Object.keys(value).length <= HTTP_OK_STATUS,
            TOO_MANY_CATEGORY_ICONS_2
         ),
   })
   .strict()
   .superRefine((value, ctx) => {
      for (const issue of contentStructureIssues(
         value.homepage.sections,
         value.pages
      ))
         ctx.addIssue({ code: CUSTOM, ...issue })
      if (
         new Set(value.footerGroups.map((group) => group.id)).size !==
         value.footerGroups.length
      )
         ctx.addIssue({
            code: CUSTOM,
            path: [FOOTER_GROUPS],
            message: DUPLICATE_ID_2,
         })
      for (const [region, items] of Object.entries(value.menus)) {
         if (new Set(items.map((item) => item.id)).size !== items.length)
            ctx.addIssue({
               code: CUSTOM,
               path: [MENUS, region],
               message: DUPLICATE_ID_2,
            })
         if (region !== BOTTOM && items.some((item) => item.action !== LINK))
            ctx.addIssue({
               code: CUSTOM,
               path: [MENUS, region],
               message: ACTION_ONLY_IN_BOTTOM_NAV_2,
            })
      }
      const requiredActions = ['categories', 'cart', 'account'] as const
      for (const action of requiredActions) {
         const matches = value.menus.bottom.filter(
            (item) => item.action === action
         )
         const formatREQUIREDBOTTOMACTIONLine353 = () => {
            const formatted =
               `REQUIRED_BOTTOM_ACTION_${action.toUpperCase()}` as const
            return formatted
         }
         if (matches.length !== 1 || !matches[0]?.visible)
            ctx.addIssue({
               code: CUSTOM,
               path: [MENUS, BOTTOM],
               message: formatREQUIREDBOTTOMACTIONLine353(),
            })
      }
      for (const region of [SOCIALS, TRUST] as const)
         if (
            new Set(value[region].map((item) => item.id)).size !==
            value[region].length
         )
            ctx.addIssue({
               code: CUSTOM,
               path: [region],
               message: DUPLICATE_ID_2,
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
         path: [HOMEPAGE, SECTIONS],
         message: INVALID_HOME_SECTION_SET_2,
      })
   if (
      new Set(homeSections.map((section) => section.sortOrder)).size !==
      homeSections.length
   )
      issues.push({
         path: [HOMEPAGE, SECTIONS],
         message: DUPLICATE_HOME_SECTION_ORDER_2,
      })
   for (const [pageId, page] of Object.entries(pages)) {
      if (
         page &&
         new Set(page.sections.map((section) => section.id)).size !==
            page.sections.length
      )
         issues.push({
            path: [PAGES, pageId, SECTIONS],
            message: DUPLICATE_PAGE_SECTION_ID_2,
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
   values.map(([label, href, icon], index) => {
      const formatLinkLine416 = () => {
         const formatted = `link-${index}` as const
         return formatted
      }
      return {
         id: formatLinkLine416(),
         label,
         href,
         icon,
         visible: true,
         sortOrder: index,
         group: '',
         action: LINK,
      }
   })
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
   appBanner: DEFAULT_APP_BANNER,
   footerGroups: DEFAULT_FOOTER_GROUPS,
   menus: {
      header: links([
         [
            runtimeT('messageLine363'),
            AMAZING_OFFERS,
            STRING_RUNTIME_T_MESSAGE_LINE36,
         ],
         [runtimeT('messageLine364'), PRODUCTS, NONE],
         [runtimeT('messageLine365'), BLOG, NONE],
         [runtimeT('titleLine134'), ABOUT, NONE],
         [runtimeT('messageLine367'), CONTACT, NONE],
      ]),
      drawer: links([
         [runtimeT('messageLine370'), ROOT_PATH, HOME],
         [
            runtimeT('messageLine364'),
            PRODUCTS,
            STRING_RUNTIME_T_MESSAGE_LINE36_2,
         ],
         [runtimeT('drawerBlog'), BLOG, 'book'],
         [runtimeT('titleLine134'), ABOUT, INFO],
         [runtimeT('messageLine367'), CONTACT, PHONE],
         [runtimeT('messageLine374'), STRING_RUNTIME_T_MESSAGE_LINE37, HELP],
      ]),
      bottom: links([
         [runtimeT('messageLine370'), ROOT_PATH, HOME],
         [runtimeT('messageLine378'), PRODUCTS, GRID],
         [
            runtimeT('messageLine379'),
            CART_2,
            STRING_RUNTIME_T_MESSAGE_LINE36_2,
         ],
         [runtimeT('messageLine380'), PROFILE, USER],
      ]).map((item, index) => ({
         ...item,
         action: ([LINK, CATEGORIES, CART, ACCOUNT] as const)[index],
      })),
      footer: links([
         [runtimeT('messageLine374'), STRING_RUNTIME_T_MESSAGE_LINE37, HELP],
         [runtimeT('messageLine387'), TERMS, INFO],
         [runtimeT('messageLine388'), SHIPPING, TRUCK],
         [
            runtimeT('messageLine389'),
            RETURNS,
            STRING_RUNTIME_T_MESSAGE_LINE36_2,
         ],
         [runtimeT('messageLine390'), PRIVACY, INFO],
         [runtimeT('titleLine134'), ABOUT, INFO],
         [runtimeT('messageLine367'), CONTACT, PHONE],
         [runtimeT('messageLine365'), BLOG, NONE],
         [runtimeT('messageLine394'), PROFILE_ORDERS, TRUCK],
         [runtimeT('messageLine395'), PROFILE_TICKETS, HELP],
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
/**
 * The path a menu href points at, for comparing entries: '/blog/',
 * '/blog?utm=x' and 'https://www.avalunashop.ir/blog' are all the magazine.
 * Exact-string comparison missed the saved production entry (labelled
 * «مجله آوالونا» under a variant href) and backfilled a second «مجله».
 */
function menuHrefPath(href: string): string {
   let path = href.trim()
   try {
      path = new URL(path).pathname
   } catch {
      path = path.split(/[?#]/u, 1)[0]
   }
   try {
      path = decodeURIComponent(path)
   } catch {
      /* keep the raw path */
   }
   if (!path.startsWith(ROOT_PATH)) path = `${ROOT_PATH}${path}`
   while (path.length > 1 && path.endsWith(ROOT_PATH)) path = path.slice(0, -1)
   return path
}

const isBackfilledBlogItem = (item: ContentMenuItem) => {
   if (item.id === 'drawer-blog') return true
   if (!item.id.startsWith('drawer-blog-')) return false
   const suffix = item.id.slice('drawer-blog-'.length)
   return suffix.length > 0 && Number.isInteger(Number(suffix))
}

/**
 * Saved drawer menus predate the blog entry (the default drawer never had
 * one, unlike header/footer), so a stored document would keep the magazine
 * out of the hamburger menu forever. Backfill it on read — after the shop
 * link when present — without touching the admin's other items, order, or
 * labels. An existing magazine item under any label or href variant, even a
 * hidden one, is respected as-is: hiding it in the panel is how the admin
 * removes it. If duplicates already slipped in (backfill plus the admin's
 * own entry), keep the admin's and drop the rest.
 */
export function withDrawerBlog(content: StorefrontContent): StorefrontContent {
   const drawer = content.menus.drawer
   const blogItems = drawer.filter((item) => menuHrefPath(item.href) === BLOG)
   if (blogItems.length === 1) return content
   if (blogItems.length > 1) {
      const keep =
         blogItems.find(
            (item) => !isBackfilledBlogItem(item) && item.visible
         ) ??
         blogItems.find((item) => !isBackfilledBlogItem(item)) ??
         blogItems.find((item) => item.visible) ??
         blogItems[0]
      const deduped = [...drawer]
         .toSorted(
            (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)
         )
         .filter(
            (item) => menuHrefPath(item.href) !== BLOG || item.id === keep.id
         )
      return {
         ...content,
         menus: {
            ...content.menus,
            drawer: deduped.map((item, index) => ({
               ...item,
               sortOrder: index,
            })),
         },
      }
   }
   const ids = new Set(drawer.map((item) => item.id))
   let id = 'drawer-blog'
   let suffix = 2
   while (ids.has(id)) {
      id = `drawer-blog-${suffix}`
      suffix++
   }
   const blogItem: ContentMenuItem = {
      id,
      label: runtimeT('drawerBlog'),
      href: BLOG,
      icon: 'book',
      visible: true,
      sortOrder: 0,
      group: '',
      action: LINK,
   }
   const ordered = [...drawer].toSorted(
      (a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)
   )
   const shopIndex = ordered.findIndex(
      (item) => menuHrefPath(item.href) === PRODUCTS
   )
   ordered.splice(
      shopIndex === -1 ? ordered.length : shopIndex + 1,
      0,
      blogItem
   )
   return {
      ...content,
      menus: {
         ...content.menus,
         drawer: ordered.map((item, index) => ({ ...item, sortOrder: index })),
      },
   }
}
export function visibleMenu(content: StorefrontContent, region: ContentRegion) {
   return content.menus[region]
      .filter((item) => item.visible)
      .toSorted((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
}
/** The install bar shows only when the admin turned it on and a real app
 *  link exists; enabled-without-a-link (or a link left disabled) stays hidden. */
export function appBannerVisible(content: StorefrontContent) {
   const value = content.appBanner
   return value.enabled && Boolean(value.androidUrl || value.iosUrl)
}
export function appBannerHref(
   content: StorefrontContent,
   platform: 'android' | 'ios' | 'other'
) {
   const value = content.appBanner
   if (platform === 'ios') return value.iosUrl || value.androidUrl
   return value.androidUrl || value.iosUrl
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
