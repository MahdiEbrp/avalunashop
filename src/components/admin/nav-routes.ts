/**
 * Single source of truth for the admin panel navigation.
 *
 * Ten destinations used to sit in one flat row and overflowed it. They are now
 * grouped into four, with "dashboard" as the first item standing alone above
 * the groups. Both the desktop sidebar and the mobile drawer read this list, so
 * the two can never drift apart.
 */
import {
   BookOpen,
   CirclePlay,
   CreditCard,
   FolderTree,
   Image,
   Images,
   LayoutDashboard,
   type LucideIcon,
   Mail,
   MessageCircle,
   Package,
   Percent,
   Receipt,
   SearchCheck,
   Settings,
   Shapes,
   ShoppingCart,
   Tag,
   Ticket,
   Truck,
   Users,
   Wallet,
} from 'lucide-react'

const ADMIN = '/admin' as const
const ADMIN_2 = '/admin/' as const
const DASHBOARD = 'dashboard' as const

export interface NavItem {
   href: string
   key: string
   icon: LucideIcon
   /** Permission section that gates this destination, if any. */
   section?: string
}

export interface NavGroup {
   /** Translation key for the 12px grey group heading. */
   titleKey: string
   items: NavItem[]
}

export const ADMIN_HOME: NavItem = {
   href: '/admin',
   key: 'dashboard',
   icon: LayoutDashboard,
}

export const ADMIN_NAV_GROUPS: NavGroup[] = [
   {
      titleKey: 'groupSales',
      items: [
         {
            href: '/admin/orders',
            section: 'orders',
            key: 'orders',
            icon: ShoppingCart,
         },
         {
            href: '/admin/tickets',
            section: 'tickets',
            key: 'tickets',
            icon: Ticket,
         },
         {
            href: '/admin/contact-inquiries',
            section: 'contact-inquiries',
            key: 'contactInquiries',
            icon: MessageCircle,
         },
         {
            href: '/admin/payments',
            section: 'payments',
            key: 'payments',
            icon: CreditCard,
         },
      ],
   },
   {
      titleKey: 'groupCatalog',
      items: [
         {
            href: '/admin/products',
            section: 'products',
            key: 'products',
            icon: Package,
         },
         {
            href: '/admin/categories',
            section: 'categories',
            key: 'categories',
            icon: FolderTree,
         },
         { href: '/admin/brands', section: 'brands', key: 'brands', icon: Tag },
         {
            href: '/admin/attributes',
            section: 'attributes',
            key: 'attributes',
            icon: Shapes,
         },
      ],
   },
   {
      titleKey: 'groupMarketing',
      items: [
         {
            href: '/admin/codes',
            section: 'codes',
            key: 'codes',
            icon: Percent,
         },
         {
            href: '/admin/banners',
            section: 'banners',
            key: 'banners',
            icon: Image,
         },
         {
            href: '/admin/stories',
            section: 'stories',
            key: 'stories',
            icon: CirclePlay,
         },
         {
            href: '/admin/blogs',
            section: 'blogs',
            key: 'blogs',
            icon: BookOpen,
         },
         { href: '/admin/media', section: 'media', key: 'media', icon: Images },
         {
            href: '/admin/seo',
            section: 'seo',
            key: 'seo',
            icon: SearchCheck,
         },
      ],
   },
   {
      titleKey: 'groupSystem',
      items: [
         { href: '/admin/users', section: 'users', key: 'users', icon: Users },
         {
            href: '/admin/shipping',
            section: 'shipping-methods',
            key: 'shipping',
            icon: Truck,
         },
         {
            href: '/admin/tax',
            section: 'tax-rates',
            key: 'tax',
            icon: Receipt,
         },
         {
            href: '/admin/gateways',
            section: 'payment-providers',
            key: 'gateways',
            icon: Wallet,
         },
         {
            href: '/admin/notifications',
            section: 'settings',
            key: 'notifications',
            icon: Mail,
         },
         {
            href: '/admin/settings',
            section: 'settings',
            key: 'settings',
            icon: Settings,
         },
      ],
   },
]

/** Flat list, in menu order, starting with the dashboard. */
export const ADMIN_NAV_ROUTES: NavItem[] = [
   ADMIN_HOME,
   ...ADMIN_NAV_GROUPS.flatMap((group) => group.items),
]

export type AdminNavRouteKey =
   | 'dashboard'
   | 'orders'
   | 'tickets'
   | 'products'
   | 'payments'
   | 'categories'
   | 'brands'
   | 'attributes'
   | 'users'
   | 'codes'
   | 'shipping'
   | 'tax'
   | 'gateways'
   | 'banners'
   | 'stories'
   | 'blogs'
   | 'media'
   | 'seo'
   | 'contactInquiries'
   | 'notifications'
   | 'settings'

export interface AdminNavRoute {
   href: string
   label: string
   icon: LucideIcon
   active: boolean
}

export const isRouteActive = (href: string, currentPath: string): boolean => {
   const formatHref = () => {
      const formatted = `${href}/` as const
      return formatted
   }
   return href === ADMIN
      ? currentPath === ADMIN || currentPath === ADMIN_2
      : currentPath === href || currentPath.startsWith(formatHref())
}

export const buildAdminNavRoutes = (
   translate: (key: AdminNavRouteKey) => string,
   currentPath: string,
   visibleSections?: readonly string[]
): AdminNavRoute[] =>
   ADMIN_NAV_ROUTES.filter(
      (item) =>
         !visibleSections ||
         !item.section ||
         visibleSections.includes(item.section)
   ).map(({ href, key, icon }) => ({
      href,
      label: translate(key as AdminNavRouteKey),
      icon,
      active: isRouteActive(href, currentPath),
   }))

/**
 * The grouped menu, already localised and with the active flag resolved.
 * The sidebar renders groups; the mobile drawer and the command palette use
 * `buildAdminNavRoutes` instead.
 */
export const buildAdminNavGroups = (
   translate: (key: AdminNavRouteKey) => string,
   currentPath: string,
   visibleSections?: readonly string[]
) => [
   {
      titleKey: null as string | null,
      items: [
         {
            href: ADMIN_HOME.href,
            label: translate(DASHBOARD),
            icon: ADMIN_HOME.icon,
            active: isRouteActive(ADMIN_HOME.href, currentPath),
         },
      ],
   },
   ...ADMIN_NAV_GROUPS.map((group) => ({
      titleKey: group.titleKey,
      items: group.items
         .filter(
            (item) =>
               !visibleSections ||
               !item.section ||
               visibleSections.includes(item.section)
         )
         .map(({ href, key, icon }) => ({
            href,
            label: translate(key as AdminNavRouteKey),
            icon,
            active: isRouteActive(href, currentPath),
         })),
   })).filter((group) => group.items.length > 0),
]
