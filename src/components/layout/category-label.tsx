import { CategoryArtwork } from '@/components/home/category-artwork'

/** One accessible category name and a consistently sized decorative thumbnail. */
export function CategoryLabel({
   category,
}: Readonly<{
   category: {
      title: string
      image?: string | null
      iconName?: import('@/lib/content-schema').ContentIconName
   }
}>) {
   return (
      <span className="flex min-w-0 items-center gap-2">
         <span
            aria-hidden="true"
            className="relative flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-primary"
         >
            <CategoryArtwork
               image={category.image}
               iconName={category.iconName}
               label={category.title}
               sizes="32px"
            />
         </span>
         <span className="line-clamp-2">{category.title}</span>
      </span>
   )
}
