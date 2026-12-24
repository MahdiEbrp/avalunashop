import { cn } from '@/lib/utils'

const NEUTRAL_TONE = 'neutral' as const

export type AdminPageTone = 'neutral' | 'brand' | 'info'

const toneClasses: Record<AdminPageTone, string> = {
   neutral: 'admin-page-surface--neutral',
   brand: 'admin-page-surface--brand',
   info: 'admin-page-surface--info',
}

/** A single, theme-scoped page surface within the admin canvas. */
export function AdminPageSurface({
   children,
   className,
   tone = NEUTRAL_TONE,
}: Readonly<{
   children: React.ReactNode
   className?: string
   tone?: AdminPageTone
}>) {
   return (
      <div
         className={cn(
            'admin-page-shadow rounded-xl border border-border p-4 sm:p-6',
            toneClasses[tone],
            className
         )}
         data-admin-page-tone={tone}
      >
         {children}
      </div>
   )
}
