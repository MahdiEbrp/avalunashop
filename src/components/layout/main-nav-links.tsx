'use client'
import { ContentMenu } from '@/components/content/content-menu'
import { cn } from '@/lib/utils'

export function MainNavLinks({ className }: Readonly<{ className?: string }>) {
   return (
      <ContentMenu
         region="header"
         className={cn('hidden items-center gap-1 lg:flex', className)}
         itemClassName="inline-flex h-9 items-center gap-1 px-2 text-xs font-medium text-foreground transition hover:text-digikala first:text-crimson first:font-bold"
      />
   )
}
