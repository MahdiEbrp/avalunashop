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
            'flex gap-4 overflow-x-auto pb-2 pt-1 md:flex-wrap md:justify-between md:gap-2 md:overflow-visible',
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
                  className="group flex w-16 shrink-0 flex-col items-center gap-2 md:w-auto md:min-w-20"
               >
                  <span className="relative flex h-14 w-14 overflow-hidden items-center justify-center rounded-2xl border border-border bg-card text-digikala shadow-sm transition motion-safe:group-hover:-translate-y-0.5 group-hover:border-digikala/40 md:h-16 md:w-16">
                     <CategoryArtwork
                        image={item.image}
                        label={item.label}
                        icon={Icon}
                        iconName={item.iconName}
                        sizes="(min-width: 768px) 64px, 56px"
                     />
                  </span>
                  <span className="line-clamp-2 max-w-16 text-center text-xs font-medium leading-4 text-foreground md:max-w-24 md:text-2xs">
                     {item.label}
                  </span>
               </Link>
            )
         })}
      </nav>
   )
}
