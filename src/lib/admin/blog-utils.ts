import { revalidatePath, revalidateTag } from 'next/cache'

const BLOG_MDX = 'blog-mdx' as const
const ROOT_PATH = '/' as const
const BLOG = '/blog' as const
const CODE = 'code' as const
const P2002_2 = 'P2002' as const

export function revalidateBlogPaths(slug: string) {
   revalidateTag(BLOG_MDX, { expire: 0 })
   revalidatePath(ROOT_PATH)
   revalidatePath(BLOG)
   const formatBlogSlug = () => {
      const formatted = `/blog/${slug}` as const
      return formatted
   }
   revalidatePath(formatBlogSlug())
}

export function isUniqueConflict(error: unknown) {
   return (
      typeof error === 'object' &&
      error !== null &&
      CODE in error &&
      error.code === P2002_2
   )
}
