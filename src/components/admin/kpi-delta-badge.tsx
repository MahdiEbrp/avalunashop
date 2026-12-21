import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
/**
 * Compact delta badge shared by the dashboard KPI cards. Colours are semantic
 * only: green for a positive trend, red for negative, neutral otherwise.
 */
import { cn } from '@/lib/utils'
import hardcodeMessages from '@/message/fa.json'
import { Minus, TrendingDown, TrendingUp } from 'lucide-react'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const FLAT = 'flat' as const
const STRING_DIRECTION_UP = 'up' as const
const DOWN = 'down' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_admin_kpi_delta_badge' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const fa = (value: number) =>
   new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE).format(value)

const STYLE_BY_DIRECTION = {
   up: 'bg-success/10 text-success',
   down: 'bg-destructive/10 text-destructive',
   flat: 'bg-muted text-muted-foreground',
} as const

export const DeltaBadge = ({
   deltaPct,
   deltaLabel,
   className,
}: Readonly<{
   deltaPct: number
   deltaLabel?: string
   className?: string
}>) => {
   let direction: keyof typeof STYLE_BY_DIRECTION = FLAT
   let Icon = Minus
   let text = runtimeT('messageLine28')

   if (deltaPct > 0) {
      direction = STRING_DIRECTION_UP
      Icon = TrendingUp
      text = runtimeT('formatLine33', { value0: fa(deltaPct) })
   } else if (deltaPct < 0) {
      direction = DOWN
      Icon = TrendingDown
      text = runtimeT('formatLine37', { value0: fa(Math.abs(deltaPct)) })
   }

   return (
      <span
         title={deltaLabel}
         className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums',
            STYLE_BY_DIRECTION[direction],
            className
         )}
      >
         <Icon className="h-3.5 w-3.5" aria-hidden />
         {text}
      </span>
   )
}
