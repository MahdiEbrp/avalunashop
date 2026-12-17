'use client'
import { type ContentRegion, visibleMenu } from '@/lib/content-schema'
import Link from 'next/link'

import { ContentIcon } from './content-icon'
import { useStorefrontContent } from './content-provider'

export function ContentMenu({
   region,
   className,
   itemClassName,
}: Readonly<{
   region: ContentRegion
   className?: string
   itemClassName?: string
}>) {
   const { content } = useStorefrontContent()
   const items = visibleMenu(content, region)
   if (region === 'footer') {
      const groups = new Map<string, typeof items>()
      for (const item of items) {
         const name = item.group.trim() || 'لینک‌های فروشگاه'
         groups.set(name, [...(groups.get(name) ?? []), item])
      }
      return (
         <nav aria-label="پیوندهای فروشگاه" className={className}>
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
      <nav aria-label={`منوی ${region}`} className={className}>
         {items.map((item) => (
            <Link key={item.id} href={item.href} className={itemClassName}>
               <ContentIcon name={item.icon} />
               <span>{item.label}</span>
            </Link>
         ))}
      </nav>
   )
}
