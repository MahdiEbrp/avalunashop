'use client'
import { type ContentRegion, visibleMenu } from '@/lib/content-schema'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

import { ContentIcon } from './content-icon'
import { useStorefrontContent } from './content-provider'

const CONTENT_MENU_NAMESPACE = 'contentMenu'
const FOOTER_REGION = 'footer'
const REGION_KEYS = {
   header: 'region_header',
   drawer: 'region_drawer',
   bottom: 'region_bottom',
   footer: 'region_footer',
} as const

export function ContentMenu({
   region,
   className,
   itemClassName,
}: Readonly<{
   region: ContentRegion
   className?: string
   itemClassName?: string
}>) {
   const t = useTranslations(CONTENT_MENU_NAMESPACE)
   const { content } = useStorefrontContent()
   const items = visibleMenu(content, region)
   if (region === FOOTER_REGION) {
      const groups = new Map<string, typeof items>()
      for (const item of items) {
         const name = item.group.trim() || t('storeLinksGroup')
         groups.set(name, [...(groups.get(name) ?? []), item])
      }
      return (
         <nav aria-label={t('storeLinks')} className={className}>
            {Array.from(groups, ([name, group]) => (
               <section key={name} className="space-y-2">
                  <h2 className="font-bold">{name}</h2>
                  {group.map((item) => (
                     <Link
                        key={item.id}
                        href={item.href}
                        className={itemClassName}
                     >
                        <ContentIcon name={item.icon} />
                        <span>{item.label}</span>
                     </Link>
                  ))}
               </section>
            ))}
         </nav>
      )
   }
   return (
      <nav
         aria-label={t('menuRegion', { region: t(REGION_KEYS[region]) })}
         className={className}
      >
         {items.map((item) => (
            <Link key={item.id} href={item.href} className={itemClassName}>
               <ContentIcon name={item.icon} />
               <span>{item.label}</span>
            </Link>
         ))}
      </nav>
   )
}
