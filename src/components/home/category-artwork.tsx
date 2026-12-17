import { ContentIcon } from '@/components/content/content-icon'
import type { ContentIconName } from '@/lib/content-schema'
import { isSafeMediaUrl } from '@/lib/media-url'
import type { LucideIcon } from 'lucide-react'
import Image from 'next/image'

const initials = new Intl.Segmenter('fa', { granularity: 'grapheme' })

/** Decorative artwork: the adjacent link text already names the category.
 * Never invent a category icon from list order. Invalid legacy URLs fall back
 * instead of reaching the image loader. The caller supplies a sized relative box.
 */
export function CategoryArtwork({
   image,
   label,
   icon: Icon,
   iconName,
   sizes,
}: Readonly<{
   image?: string | null
   label: string
   icon?: LucideIcon
   iconName?: ContentIconName
   sizes: string
}>) {
   if (image && isSafeMediaUrl(image))
      return (
         <Image
            src={image}
            alt=""
            fill
            sizes={sizes}
            className="object-contain p-1"
         />
      )
   if (iconName && iconName !== 'none')
      return <ContentIcon name={iconName} className="h-6 w-6 md:h-7 md:w-7" />
   if (Icon)
      return <Icon className="h-6 w-6 md:h-7 md:w-7" aria-hidden="true" />
   return (
      <span aria-hidden="true" className="text-xl font-black">
         {initials.segment(label.trim())[Symbol.iterator]().next().value
            ?.segment ?? '؟'}
      </span>
   )
}
