import { cn } from '@/lib/utils'
import {
   CalendarRangeIcon,
   DropletsIcon,
   FootprintsIcon,
   GlobeIcon,
   LayersIcon,
   ListChecksIcon,
   type LucideIcon,
   PackageIcon,
   PaletteIcon,
   RulerIcon,
   ShieldCheckIcon,
   ShirtIcon,
   SparklesIcon,
   UsersIcon,
} from 'lucide-react'

/**
 * Icon per structured spec preset (`src/lib/spec-presets.ts`), keyed by the
 * definition's stable machine key. Unknown/hand-made specs get no icon —
 * the row still renders, it just does not pretend to be a preset.
 */
const SPEC_ICONS: Record<string, LucideIcon> = {
   material: ShirtIcon,
   leg_type: RulerIcon,
   thickness: LayersIcon,
   season: CalendarRangeIcon,
   foot_size: FootprintsIcon,
   audience: UsersIcon,
   usage: SparklesIcon,
   pattern: PaletteIcon,
   features: ListChecksIcon,
   pack_count: PackageIcon,
   washing: DropletsIcon,
   origin_country: GlobeIcon,
   authenticity: ShieldCheckIcon,
}

export function hasSpecIcon(key: string | null | undefined): boolean {
   return Boolean(key && SPEC_ICONS[key])
}

export function SpecIcon({
   specKey,
   className,
}: Readonly<{
   specKey: string | null | undefined
   className?: string
}>) {
   const Icon = specKey ? SPEC_ICONS[specKey] : undefined
   if (!Icon) return null
   return (
      <Icon
         aria-hidden="true"
         className={cn('h-4 w-4 shrink-0 text-digikala', className)}
      />
   )
}
