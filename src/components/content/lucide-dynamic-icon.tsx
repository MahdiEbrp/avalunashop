'use client'

import { DynamicIcon } from 'lucide-react/dynamic'
import type { ComponentProps } from 'react'

type IconName = ComponentProps<typeof DynamicIcon>['name']

/**
 * Lazy lucide renderer. Importing this module pulls lucide's
 * dynamic-import map (~140KB), so `ContentIcon` loads it through
 * `next/dynamic` only when a `lucide:` value actually renders — pages
 * using legacy curated icons never pay for the full catalogue, and each
 * rendered icon is its own tiny chunk.
 */
export function LucideDynamicIcon({
   name,
   className,
}: Readonly<{ name: string; className?: string }>) {
   return (
      <DynamicIcon
         name={name as IconName}
         className={className}
         aria-hidden="true"
         fallback={() => <span className={className} aria-hidden="true" />}
      />
   )
}
