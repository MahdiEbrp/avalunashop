import { blogInputSchema, toBlogWriteData } from '@/lib/admin/blog-schema'
import { isUniqueConflict, revalidateBlogPaths } from '@/lib/admin/blog-utils'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const PAGE_SIZE = 25

export async function GET(req: Request) {
   if (!(await requirePermission(req, 'blogs', 'read'))) return forbidden()
   const url = new URL(req.url)
   const rawPage = Number(url.searchParams.get('page') ?? 1)
   const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1
   const query = url.searchParams.get('q')?.trim().slice(0, 120) ?? ''
   const where = query
      ? {
           OR: [
              { title: { contains: query, mode: 'insensitive' as const } },
              { slug: { contains: query, mode: 'insensitive' as const } },
           ],
        }
      : {}
   const [total, posts, authors] = await Promise.all([
      prisma.blog.count({ where }),
      prisma.blog.findMany({
         where,
         include: { author: { select: { name: true } } },
         orderBy: [{ updatedAt: 'desc' }, { slug: 'asc' }],
         skip: (page - 1) * PAGE_SIZE,
         take: PAGE_SIZE,
      }),
      prisma.author.findMany({
         select: { id: true, name: true, email: true },
         orderBy: [{ name: 'asc' }, { email: 'asc' }],
      }),
   ])
   return NextResponse.json({
      posts,
      authors,
      total,
      page,
      pageSize: PAGE_SIZE,
   })
}

export async function POST(req: Request) {
   if (!(await requirePermission(req, 'blogs', 'write'))) return forbidden()
   try {
      const input = blogInputSchema.parse(await req.json())
      const post = await prisma.blog.create({ data: toBlogWriteData(input) })
      revalidateBlogPaths(post.slug)
      return NextResponse.json(post, { status: 201 })
   } catch (error) {
      if (error instanceof ZodError)
         return NextResponse.json({ message: 'INVALID_BLOG' }, { status: 400 })
      if (isUniqueConflict(error))
         return NextResponse.json(
            { message: 'BLOG_SLUG_TAKEN' },
            { status: 409 }
         )
      return NextResponse.json({ message: 'BLOG_SAVE_FAILED' }, { status: 500 })
   }
}
