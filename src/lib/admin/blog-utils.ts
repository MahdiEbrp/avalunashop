import { revalidatePath, revalidateTag } from 'next/cache'

export function revalidateBlogPaths(slug: string) {
   revalidateTag('blog-mdx', { expire: 0 })
   revalidatePath('/')
   revalidatePath('/blog')
   revalidatePath(`/blog/${slug}`)
}

export function isUniqueConflict(error: unknown) {
   return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
   )
}
