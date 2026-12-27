import {
   type Level,
   type Section,
   hasPermission,
   isPrimaryAdministrator,
} from '@/lib/permissions'
import type messages from '@/message/fa.json'
import {
   CreditCard,
   FileText,
   KeyRound,
   LayoutGrid,
   type LucideIcon,
   Mail,
   Receipt,
   ReceiptText,
   ShieldCheck,
   Truck,
} from 'lucide-react'

const CONTRACT_PRIMARY_ADMIN = 'primary-admin' as const

export type SettingsKey = keyof typeof messages.adminSettings

export interface SettingsNavItem {
   href: string
   titleKey: SettingsKey
   descriptionKey: SettingsKey
   icon: LucideIcon
   /** Hides links only; destination pages and APIs retain their own guards. */
   requires?: { section: Section; level: Level } | 'primary-admin'
}
export interface SettingsNavGroup {
   id: string
   titleKey: SettingsKey
   items: SettingsNavItem[]
}

export const SETTINGS_NAV: SettingsNavGroup[] = [
   {
      id: 'appearance',
      titleKey: 'groupAppearance',
      items: [
         {
            href: '/admin/settings/content',
            titleKey: 'contentTitle',
            descriptionKey: 'contentDescription',
            icon: FileText,
            requires: 'primary-admin',
         },
         {
            href: '/admin/settings/category-menu',
            titleKey: 'categoryMenu',
            descriptionKey: 'categoryMenuDescription',
            icon: LayoutGrid,
            requires: 'primary-admin',
         },
      ],
   },
   {
      id: 'sales',
      titleKey: 'groupSales',
      items: [
         {
            href: '/admin/tax',
            titleKey: 'taxCardTitle',
            descriptionKey: 'taxDescription',
            icon: Receipt,
            requires: { section: 'tax-rates', level: 'read' },
         },
         {
            href: '/admin/settings/invoice',
            titleKey: 'invoiceTitle',
            descriptionKey: 'invoiceDescription',
            icon: ReceiptText,
            requires: { section: 'settings', level: 'write' },
         },
         {
            href: '/admin/gateways',
            titleKey: 'gatewayCardTitle',
            descriptionKey: 'gatewayDescription',
            icon: CreditCard,
            requires: { section: 'payment-providers', level: 'read' },
         },
         {
            href: '/admin/shipping',
            titleKey: 'shippingTitle',
            descriptionKey: 'shippingDescription',
            icon: Truck,
            requires: { section: 'shipping-methods', level: 'read' },
         },
      ],
   },
   {
      id: 'account',
      titleKey: 'groupAccount',
      items: [
         {
            href: '/admin/settings/auth',
            titleKey: 'authTitle',
            descriptionKey: 'authDescription',
            icon: ShieldCheck,
            requires: { section: 'settings', level: 'write' },
         },
      ],
   },
   {
      id: 'advanced',
      titleKey: 'groupAdvanced',
      items: [
         {
            href: '/admin/settings/email-sms',
            titleKey: 'emailSmsTitle',
            descriptionKey: 'emailSmsDescription',
            icon: Mail,
            requires: { section: 'settings', level: 'write' },
         },
         {
            href: '/admin/settings/advanced',
            titleKey: 'keysSectionTitle',
            descriptionKey: 'keysSectionDesc',
            icon: KeyRound,
            requires: { section: 'settings', level: 'write' },
         },
      ],
   },
]

export function visibleSettingsNav(
   roles: readonly string[]
): SettingsNavGroup[] {
   return SETTINGS_NAV.map((group) => ({
      ...group,
      items: group.items.filter(
         (item) =>
            !item.requires ||
            (item.requires === CONTRACT_PRIMARY_ADMIN
               ? isPrimaryAdministrator(roles)
               : hasPermission(
                    roles,
                    item.requires.section,
                    item.requires.level
                 ) || isPrimaryAdministrator(roles))
      ),
   })).filter((group) => group.items.length > 0)
}
