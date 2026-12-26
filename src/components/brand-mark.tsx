import { cn } from '@/lib/utils'
import Image from 'next/image'

interface BrandMarkProps {
   title: string
   logo?: string | null
   className?: string
}

/** Brand logo on a white plaque, or a monogram initial when none uploaded. */
export function BrandMark({
   title,
   logo,
   className,
}: Readonly<BrandMarkProps>) {
   return (
      <span
         className={cn(
            'relative grid size-10 shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-border',
            className
         )}
      >
         {logo ? (
            <Image
               fill
               sizes="40px"
               src={logo}
               alt={title}
               className="object-contain p-1"
            />
         ) : (
            <span aria-hidden className="text-sm font-bold text-digikala">
               {title.trim().charAt(0) || '؟'}
            </span>
         )}
      </span>
   )
}
