import { blogPatchSchema, toBlogWriteData } from '@/lib/admin/blog-schema'
import { isUniqueConflict, revalidateBlogPaths } from '@/lib/admin/blog-utils'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

type RouteContext = Readonly<{ params: Promise<{ slug: string }> }>

export async function GET(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, 'blogs', 'read'))) return forbidden()
   const { slug } = await params
   const post = await prisma.blog.findUnique({ where: { slug } })
   return post
      ? NextResponse.json(post)
      : NextResponse.json({ message: 'BLOG_NOT_FOUND' }, { status: 404 })
}

export async function PATCH(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, 'blogs', 'write'))) return forbidden()
   const { slug } = await params
   try {
      const input = blogPatchSchema.parse(await req.json())
      const existing = await prisma.blog.findUnique({ where: { slug } })
      if (!existing)
         return NextResponse.json(
            { message: 'BLOG_NOT_FOUND' },
            { status: 404 }
         )
      const updated = await prisma.blog.update({
         where: { slug },
         data: toBlogWriteData(input),
      })
      revalidateBlogPaths(slug)
      if (updated.slug !== slug) revalidateBlogPaths(updated.slug)
      return NextResponse.json(updated)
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

export async function DELETE(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, 'blogs', 'write'))) return forbidden()
   const { slug } = await params
   const existing = await prisma.blog.findUnique({ where: { slug } })
   if (!existing)
      return NextResponse.json({ message: 'BLOG_NOT_FOUND' }, { status: 404 })
   try {
      const deleted = await prisma.blog.delete({ where: { slug } })
      revalidateBlogPaths(slug)
      return NextResponse.json({ deleted: true, slug: deleted.slug })
   } catch {
      return NextResponse.json(
         { message: 'BLOG_DELETE_FAILED' },
         { status: 500 }
      )
   }
}
