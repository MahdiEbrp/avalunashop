import type { ContentIconName } from '@/lib/content-schema'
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

const DEFAULT_ICON_CLASS = 'h-5 w-5'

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
export function ContentIcon({
   name,
   className = DEFAULT_ICON_CLASS,
}: Readonly<{ name: ContentIconName; className?: string }>) {
   const Icon = icons[name]
   return Icon ? <Icon className={className} aria-hidden="true" /> : null
}
