import {
   IMAGE_LOADING_EAGER,
   IMAGE_LOADING_LAZY,
   IMAGE_PRIORITY_AUTO,
   IMAGE_PRIORITY_HIGH,
} from '@/lib/storefront-constants'
import Image, { getImageProps } from 'next/image'

/** Browser-selected art direction: one image, not two CSS-hidden downloads. */
export function BannerImage({
   image,
   mobileImage,
   label,
   sizes,
   className,
   eager = false,
}: Readonly<{
   image: string
   mobileImage?: string | null
   label: string
   sizes: string
   className?: string
   eager?: boolean
}>) {
   const mobile =
      mobileImage && mobileImage !== image
         ? getImageProps({ src: mobileImage, alt: label, fill: true, sizes })
              .props
         : null

   return (
      <picture>
         {mobile ? (
            <source
               media="(max-width: 639px)"
               srcSet={mobile.srcSet}
               sizes={sizes}
            />
         ) : null}
         <Image
            src={image}
            alt={label}
            fill
            sizes={sizes}
            loading={eager ? IMAGE_LOADING_EAGER : IMAGE_LOADING_LAZY}
            fetchPriority={eager ? IMAGE_PRIORITY_HIGH : IMAGE_PRIORITY_AUTO}
            className={className}
         />
      </picture>
   )
}
