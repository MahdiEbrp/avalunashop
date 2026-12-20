'use client'

import { ContentIcon } from '@/components/content/content-icon'
import {
   Accordion,
   AccordionContent,
   AccordionItem,
   AccordionTrigger,
} from '@/components/ui/accordion'
import type { ContentIconName } from '@/lib/content-schema'
import { cn } from '@/lib/utils'
import Link from 'next/link'

export interface FooterLinkGroup {
   id: string
   title: string
   links: { id: string; title: string; href: string; icon?: ContentIconName }[]
}

/**
 * The link columns: static columns on md+, a single-open accordion on mobile.
 * Split out so the footer itself stays a server component.
 */
export function FooterLinkGroups({
   groups,
   className,
}: Readonly<{
   groups: FooterLinkGroup[]
   className?: string
}>) {
   const columns = groups.length === 1 ? 'sm:grid-cols-1' : 'sm:grid-cols-2'
   return (
      <nav aria-label="پیوندهای فروشگاه">
         {/* md and up: static columns */}
         <div
            className={cn(
               'hidden gap-7 text-right sm:grid',
               columns,
               groups.length >= 3 && 'lg:grid-cols-3',
               className
            )}
         >
            {groups.map((group) => (
               <div key={group.id}>
                  <h2 className="mb-3 text-xs font-extrabold text-foreground">
                     {group.title}
                  </h2>
                  <ul className="space-y-2">
                     {group.links.map((link) => (
                        <li key={link.id}>
                           <Link
                              href={link.href}
                              className="text-2xs text-muted-foreground transition-colors hover:text-digikala"
                           >
                              <span className="inline-flex items-center gap-2">
                                 <ContentIcon name={link.icon ?? 'none'} />
                                 {link.title}
                              </span>
                           </Link>
                        </li>
                     ))}
                  </ul>
               </div>
            ))}
         </div>

         {/* <md: single-open accordion */}
         <Accordion
            type="single"
            collapsible
            className="w-full sm:hidden"
            defaultValue={groups[0]?.id}
         >
            {groups.map((group) => (
               <AccordionItem key={group.id} value={group.id}>
                  <AccordionTrigger>{group.title}</AccordionTrigger>
                  <AccordionContent>
                     <ul className="space-y-2.5">
                        {group.links.map((link) => (
                           <li key={link.id}>
                              <Link
                                 href={link.href}
                                 className="text-xs text-muted-foreground transition-colors hover:text-digikala"
                              >
                                 <span className="inline-flex items-center gap-2">
                                    <ContentIcon name={link.icon ?? 'none'} />
                                    {link.title}
                                 </span>
                              </Link>
                           </li>
                        ))}
                     </ul>
                  </AccordionContent>
               </AccordionItem>
            ))}
         </Accordion>
      </nav>
   )
}
