import {
   type ContentRegion,
   type StorefrontContent,
   visibleMenu,
} from '@/lib/content-schema'
import Link from 'next/link'

import { ContentIcon } from './content-icon'

export function ContentPreview({
   content,
   region,
}: Readonly<{
   content: StorefrontContent
   region: ContentRegion
}>) {
   return (
      <div className="rounded-lg border border-dashed p-3">
         <p className="mb-2 text-xs font-bold text-muted-foreground">
            پیش‌نمایش
         </p>
         <nav
            aria-label={`پیش‌نمایش ${region}`}
            className="flex flex-wrap gap-2"
         >
            {visibleMenu(content, region).map((item) => (
               <Link
                  key={item.id}
                  href={item.href}
                  className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-1 text-xs"
               >
                  <ContentIcon name={item.icon} />
                  {item.label}
               </Link>
            ))}
         </nav>
      </div>
   )
}
