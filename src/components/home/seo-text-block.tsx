import { cn } from '@/lib/utils'
import type { SeoTextContent } from '@/types/home'

import { ExpandableText } from './expandable-text'

/**
 * The SEO under-fold block: a keyword-rich heading + body, clamped behind
 * the expand toggle. Server-rendered — the copy is indexable either way.
 */
export function SeoTextBlock({
   content,
   expandLabel,
   collapseLabel,
   className,
}: Readonly<{
   content: SeoTextContent
   expandLabel: string
   collapseLabel: string
   className?: string
}>) {
   return (
      <section
         aria-label={content.title}
         className={cn(
            'rounded-3xl border border-border bg-card p-5 shadow-card md:p-8',
            className
         )}
      >
         <div className="flex items-start gap-3">
            <span
               aria-hidden="true"
               className="mt-1 h-8 w-1.5 shrink-0 rounded-full bg-digikala"
            />
            <h2 className="text-base font-black leading-7 text-foreground md:text-xl md:leading-8">
               {content.title}
            </h2>
         </div>
         <ExpandableText
            text={content.body}
            expandLabel={expandLabel}
            collapseLabel={collapseLabel}
            className="mt-3 max-w-4xl"
         />
      </section>
   )
}
