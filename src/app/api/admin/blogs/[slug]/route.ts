import {
   blogPatchSchema,
   blogPublishViolations,
   toBlogWriteData,
} from '@/lib/admin/blog-schema'
import { isUniqueConflict, revalidateBlogPaths } from '@/lib/admin/blog-utils'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const CONTRACT_BLOGS = 'blogs' as const
const READ_ACCESS = 'read' as const
const CODE_BLOG_NOT_FOUND = 'BLOG_NOT_FOUND' as const
const WRITE_ACCESS = 'write' as const
const CODE_INVALID_BLOG = 'INVALID_BLOG' as const
const CODE_BLOG_SLUG_TAKEN = 'BLOG_SLUG_TAKEN' as const
const CODE_BLOG_SAVE_FAILED = 'BLOG_SAVE_FAILED' as const
const CODE_BLOG_DELETE_FAILED = 'BLOG_DELETE_FAILED' as const

type RouteContext = Readonly<{ params: Promise<{ slug: string }> }>

export async function GET(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, CONTRACT_BLOGS, READ_ACCESS)))
      return forbidden()
   const { slug } = await params
   const post = await prisma.blog.findUnique({ where: { slug } })
   return post
      ? NextResponse.json(post)
      : NextResponse.json({ message: CODE_BLOG_NOT_FOUND }, { status: 404 })
}

async function PATCHImpl(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, CONTRACT_BLOGS, WRITE_ACCESS)))
      return forbidden()
   const { slug } = await params
   try {
      const input = blogPatchSchema.parse(await req.json())
      const existing = await prisma.blog.findUnique({ where: { slug } })
      if (!existing)
         return NextResponse.json(
            { message: CODE_BLOG_NOT_FOUND },
            { status: 404 }
         )
      /* Publishing is gated on the resulting post, not the patch alone:
         a draft saved without a cover must not become published by a
         patch that only flips isPublished. */
      const resulting = { ...existing, ...input }
      if (resulting.isPublished && blogPublishViolations(resulting).length > 0)
         return NextResponse.json(
            { message: CODE_INVALID_BLOG },
            { status: 400 }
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
         return NextResponse.json(
            { message: CODE_INVALID_BLOG },
            { status: 400 }
         )
      if (isUniqueConflict(error))
         return NextResponse.json(
            { message: CODE_BLOG_SLUG_TAKEN },
            { status: 409 }
         )
      return NextResponse.json(
         { message: CODE_BLOG_SAVE_FAILED },
         { status: 500 }
      )
   }
}

async function DELETEImpl(req: Request, { params }: RouteContext) {
   if (!(await requirePermission(req, CONTRACT_BLOGS, WRITE_ACCESS)))
      return forbidden()
   const { slug } = await params
   const existing = await prisma.blog.findUnique({ where: { slug } })
   if (!existing)
      return NextResponse.json(
         { message: CODE_BLOG_NOT_FOUND },
         { status: 404 }
      )
   try {
      const deleted = await prisma.blog.delete({ where: { slug } })
      revalidateBlogPaths(slug)
      return NextResponse.json({ deleted: true, slug: deleted.slug })
   } catch {
      return NextResponse.json(
         { message: CODE_BLOG_DELETE_FAILED },
         { status: 500 }
      )
   }
}

export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
