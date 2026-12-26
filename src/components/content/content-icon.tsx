import {
   type ContentIconName,
   customIconUrl,
   parseIconValue,
} from '@/lib/icon-value'
import { InstagramLogoIcon } from '@radix-ui/react-icons'
import {
   BookOpenIcon,
   CableIcon,
   CircleHelpIcon,
   GiftIcon,
   Grid2X2Icon,
   HeadphonesIcon,
   HomeIcon,
   InfoIcon,
   LaptopIcon,
   LinkIcon,
   MailIcon,
   PhoneIcon,
   ShirtIcon,
   ShoppingBagIcon,
   SparklesIcon,
   TruckIcon,
   UserRoundIcon,
   WatchIcon,
   ZapIcon,
} from 'lucide-react'
import dynamic from 'next/dynamic'

const DEFAULT_ICON_CLASS = 'h-5 w-5'
const NONE_KIND = 'none'
const LUCIDE_KIND = 'lucide'
const CUSTOM_KIND = 'custom'

const icons = {
   none: null,
   home: HomeIcon,
   grid: Grid2X2Icon,
   bag: ShoppingBagIcon,
   user: UserRoundIcon,
   phone: PhoneIcon,
   mail: MailIcon,
   info: InfoIcon,
   help: CircleHelpIcon,
   truck: TruckIcon,
   gift: GiftIcon,
   sparkles: SparklesIcon,
   watch: WatchIcon,
   shirt: ShirtIcon,
   headphones: HeadphonesIcon,
   laptop: LaptopIcon,
   cable: CableIcon,
   zap: ZapIcon,
   instagram: InstagramLogoIcon,
   link: LinkIcon,
   book: BookOpenIcon,
}
/* Loaded only when a `lucide:` value renders (see lucide-dynamic-icon). */
const LucideDynamicIcon = dynamic(
   () =>
      import('./lucide-dynamic-icon').then(
         (module) => module.LucideDynamicIcon
      ),
   {
      loading: () => <span className={DEFAULT_ICON_CLASS} aria-hidden="true" />,
   }
)

export function ContentIcon({
   name,
   className = DEFAULT_ICON_CLASS,
}: Readonly<{ name: ContentIconName; className?: string }>) {
   const parsed = parseIconValue(name)
   if (parsed.kind === NONE_KIND) return null
   if (parsed.kind === LUCIDE_KIND) {
      return <LucideDynamicIcon name={parsed.name} className={className} />
   }
   if (parsed.kind === CUSTOM_KIND) {
      /* Sanitized at upload, served with sandbox CSP, rendered via <img>:
         the SVG can never run script in page context. */
      return (
         // eslint-disable-next-line @next/next/no-img-element -- SVG icon, optimizer cannot process it
         <img
            src={customIconUrl(parsed.id)}
            alt=""
            aria-hidden="true"
            className={className}
            loading="lazy"
         />
      )
   }
   const Icon = icons[parsed.name]
   return Icon ? <Icon className={className} aria-hidden="true" /> : null
}
