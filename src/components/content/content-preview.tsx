import {
   type ContentRegion,
   type StorefrontContent,
   visibleMenu,
} from '@/lib/content-schema'
import { useTranslations } from 'next-intl'
import Link from 'next/link'

import { ContentIcon } from './content-icon'

const PREVIEW_NAMESPACE = 'contentPreview'
const REGION_KEYS = {
   header: 'region_header',
   drawer: 'region_drawer',
   bottom: 'region_bottom',
   footer: 'region_footer',
} as const

export function ContentPreview({
   content,
   region,
}: Readonly<{
   content: StorefrontContent
   region: ContentRegion
}>) {
   const t = useTranslations(PREVIEW_NAMESPACE)
   return (
      <div className="rounded-lg border border-dashed p-3">
         <p className="mb-2 text-xs font-bold text-muted-foreground">
            {t('preview')}
         </p>
         <nav
            aria-label={t('previewRegion', { region: t(REGION_KEYS[region]) })}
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
