import {
   blogPatchSchema,
   blogPublishViolations,
   toBlogWriteData,
} from '@/lib/admin/blog-schema'
import { isUniqueConflict, revalidateBlogPaths } from '@/lib/admin/blog-utils'
import { auditActorRole, diffFields, recordAudit } from '@/lib/audit'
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
const ACTION_BLOG_POST_UPDATE = 'BLOG_POST_UPDATE' as const
const ACTION_BLOG_POST_DELETE = 'BLOG_POST_DELETE' as const
const ENTITY_BLOG_POST = 'BlogPost' as const

interface AuditableBlogRow {
   slug?: string | null
   title?: string | null
   image?: string | null
   description?: string | null
   content?: string | null
   isPublished?: boolean | null
   publishedAt?: Date | string | null
   categories?: string[] | null
   keywords?: string[] | null
   authorId?: string | null
}

/**
 * The post columns the trail compares. `content` is included on purpose:
 * a body-only edit is the commonest blog change there is, and excluding it
 * would make that edit a «no-op» with no row.
 */
function auditableBlog(row: AuditableBlogRow) {
   return {
      slug: row.slug ?? null,
      title: row.title ?? null,
      image: row.image ?? null,
      description: row.description ?? null,
      content: row.content ?? null,
      isPublished: row.isPublished ?? null,
      publishedAt:
         row.publishedAt instanceof Date
            ? row.publishedAt.toISOString()
            : (row.publishedAt ?? null),
      categories: row.categories ?? [],
      keywords: row.keywords ?? [],
      authorId: row.authorId ?? null,
   }
}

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
   const actor = await requirePermission(req, CONTRACT_BLOGS, WRITE_ACCESS)
   if (!actor) return forbidden()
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
      const updated = await prisma.$transaction(async (tx) => {
         const saved = await tx.blog.update({
            where: { slug },
            data: toBlogWriteData(input),
         })
         const changes = diffFields(
            auditableBlog(existing),
            auditableBlog(saved)
         )
         if (changes) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: ACTION_BLOG_POST_UPDATE,
               entityType: ENTITY_BLOG_POST,
               /* Keyed by the resulting slug: that is the post's id after
                  this write, and the old slug is in the diff. */
               entityId: saved.slug,
               changes,
            })
         }
         return saved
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
   const actor = await requirePermission(req, CONTRACT_BLOGS, WRITE_ACCESS)
   if (!actor) return forbidden()
   const { slug } = await params
   const existing = await prisma.blog.findUnique({ where: { slug } })
   if (!existing)
      return NextResponse.json(
         { message: CODE_BLOG_NOT_FOUND },
         { status: 404 }
      )
   try {
      const deleted = await prisma.$transaction(async (tx) => {
         const removed = await tx.blog.delete({ where: { slug } })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_BLOG_POST_DELETE,
            entityType: ENTITY_BLOG_POST,
            entityId: slug,
            metadata: { before: auditableBlog(existing) },
         })
         return removed
      })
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
