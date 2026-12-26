'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useTheme } from 'next-themes'
import * as React from 'react'

const VARIANT_STACKED = 'stacked' as const
const VARIANT_COMPACT = 'compact' as const

const OPTIONS = [
   { key: 'themeLight', value: 'light', Icon: Sun },
   { key: 'themeDark', value: 'dark', Icon: Moon },
   { key: 'themeSystem', value: 'system', Icon: Monitor },
] as const

/**
 * The three-way theme picker: روشن / تیره / سیستم.
 *
 * One control for every surface — admin sidebar account menu, admin mobile
 * drawer, storefront nav row, storefront mobile drawer and both sign-in
 * screens. It used to live under `components/admin/` and only the admin
 * rendered it, so a theme chosen there followed the shopper into the
 * storefront (same origin, same localStorage key) with no way back short of
 * re-entering the panel. A second copy would have drifted — the sidebar's
 * version already had to be fixed once for comparing against `resolvedTheme`
 * instead of `theme`, and a duplicate would have carried the same latent bug.
 *
 * `compact` is the one-line form for the storefront's 44px navigation row;
 * the stacked form is for menus, drawers and cards.
 */
export function ThemePicker({
   className,
   variant = VARIANT_STACKED,
}: Readonly<{
   className?: string
   variant?: typeof VARIANT_STACKED | typeof VARIANT_COMPACT
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminNav)
   const { theme, setTheme } = useTheme()
   const compact = variant === VARIANT_COMPACT

   return (
      <div
         role="group"
         aria-label={t('theme')}
         className={cn(
            compact
               ? 'flex items-center gap-1'
               : 'grid grid-cols-3 gap-1 px-1 pb-1',
            className
         )}
      >
         {OPTIONS.map(({ key, value, Icon }) => (
            <ButtonBase
               key={value}
               type="button"
               role="menuitemradio"
               /* `theme`, not `resolvedTheme`: the latter is only ever 'light'
                  or 'dark', so choosing «سیستم» left every option unchecked and
                  the menu appeared to have no selection at all. */
               aria-checked={theme === value}
               onClick={() => {
                  setTheme(value)
               }}
               /* `min-w-0` lets the label truncate instead of forcing the column
                  wider than its third. */
               className={cn(
                  'flex min-w-0 items-center rounded-sm text-xs transition-colors',
                  compact
                     ? 'h-8 shrink-0 gap-1 px-2'
                     : 'flex-col gap-1.5 px-1 py-2',
                  theme === value
                     ? 'bg-accent text-accent-foreground font-semibold'
                     : 'hover:bg-secondary text-muted-foreground'
               )}
            >
               <Icon className="size-4 shrink-0" aria-hidden />
               <span
                  className={cn(
                     'truncate',
                     compact ? '' : 'w-full text-center'
                  )}
               >
                  {t(key)}
               </span>
            </ButtonBase>
         ))}
      </div>
   )
}
