import { CategoryArtwork } from '@/components/home/category-artwork'
import { cn } from '@/lib/utils'
import type { ShortcutItem } from '@/types/home'
import {
   CableIcon,
   GiftIcon,
   HeadphonesIcon,
   HomeIcon,
   LaptopIcon,
   type LucideIcon,
   PhoneIcon,
   ShirtIcon,
   ShoppingBagIcon,
   SparklesIcon,
   WatchIcon,
} from 'lucide-react'
import Link from 'next/link'

const ICONS: Record<NonNullable<ShortcutItem['icon']>, LucideIcon> = {
   phone: PhoneIcon,
   laptop: LaptopIcon,
   watch: WatchIcon,
   headphones: HeadphonesIcon,
   cable: CableIcon,
   bag: ShoppingBagIcon,
   gift: GiftIcon,
   shirt: ShirtIcon,
   sparkles: SparklesIcon,
   home: HomeIcon,
}

const FEW_SHORTCUTS_MAX = 6

/**
 * The round icon rail under the hero. Horizontal scroll on mobile, wrapped
 * grid on desktop. Entries come from the home page (derived from categories).
 */
export function ShortcutIcons({
   items,
   ariaLabel,
   className,
}: Readonly<{
   items: ShortcutItem[]
   ariaLabel: string
   className?: string
}>) {
   if (items.length === 0) return null

   return (
      <nav
         aria-label={ariaLabel}
         className={cn(
            'scrollbar-none flex snap-x gap-3 overflow-x-auto pb-2 pt-1 md:flex-wrap md:gap-3 md:overflow-visible',
            /* Few shortcuts centre as a group instead of pinning to the
               inline-start with the rest of the row empty. */
            items.length <= FEW_SHORTCUTS_MAX
               ? 'justify-center md:justify-center'
               : 'md:justify-between',
            className
         )}
      >
         {items.map((item) => {
            const Icon =
               item.icon && Object.hasOwn(ICONS, item.icon)
                  ? ICONS[item.icon]
                  : undefined
            return (
               <Link
                  key={item.id}
                  href={item.href}
                  className="group flex w-20 shrink-0 snap-start flex-col items-center gap-2.5 md:w-auto md:min-w-24"
               >
                  <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-3xl border border-border bg-card text-digikala shadow-card transition motion-safe:group-hover:-translate-y-0.5 group-hover:border-digikala/40 group-hover:shadow-lift md:h-20 md:w-20">
                     <CategoryArtwork
                        image={item.image}
                        label={item.label}
                        icon={Icon}
                        iconName={item.iconName}
                        sizes="(min-width: 768px) 80px, 64px"
                     />
                  </span>
                  <span className="line-clamp-2 max-w-20 text-center text-xs font-semibold leading-5 text-foreground md:max-w-24">
                     {item.label}
                  </span>
               </Link>
            )
         })}
      </nav>
   )
}
