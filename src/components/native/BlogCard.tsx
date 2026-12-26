import { Card, CardContent, CardFooter, CardHeader } from '@/components/ui/card'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { useTranslations } from 'next-intl'
import Image from 'next/image'
import Link from 'next/link'

const BLOG_PATH_PREFIX = '/blog/'

export interface BlogPost {
   title: string
   image: string | null
   slug: string
   /* Prisma `User.name` is nullable; the card already renders `author?.name`. */
   author?: { name: string | null } | null
}

export function BlogPostCard({ post }: Readonly<{ post: BlogPost }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.blogCard)
   const { title, image, slug, author } = post

   return (
      <Link href={`${BLOG_PATH_PREFIX}${slug}`}>
         <Card className="h-full">
            <CardHeader className="p-0">
               <div className="relative h-60 w-full bg-muted">
                  {image ? (
                     <Image
                        className="rounded-t-lg object-cover"
                        src={image}
                        alt={t('imageAlt')}
                        fill
                        sizes="(min-width: 1000px) 30vw, 50vw"
                     />
                  ) : null}
               </div>
            </CardHeader>
            <CardContent className="grid gap-4 p-4">
               <h5 className="">{title}</h5>
            </CardContent>
            <CardFooter>
               <p className="block text-sm text-foreground dark:text-muted-foreground">
                  <span>{author?.name}</span>
               </p>
            </CardFooter>
         </Card>
      </Link>
   )
}
