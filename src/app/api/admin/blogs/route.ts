import { ensureBlogAuthorForActor } from '@/lib/admin/blog-author'
import { blogInputSchema, toBlogWriteData } from '@/lib/admin/blog-schema'
import { isUniqueConflict, revalidateBlogPaths } from '@/lib/admin/blog-utils'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import prisma from '@/lib/prisma'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'

const CONTRACT_BLOGS = 'blogs' as const
const READ_ACCESS = 'read' as const
const CURRENT_PAGE_ARIA = 'page' as const
const Q_HEADER = 'q' as const
const MAX_BLOG_SEARCH_LENGTH = 120
const CASE_INSENSITIVE = 'insensitive' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const WRITE_ACCESS = 'write' as const
const CODE_INVALID_BLOG = 'INVALID_BLOG' as const
const CODE_BLOG_SLUG_TAKEN = 'BLOG_SLUG_TAKEN' as const
const CODE_BLOG_SAVE_FAILED = 'BLOG_SAVE_FAILED' as const
const ACTION_BLOG_POST_CREATE = 'BLOG_POST_CREATE' as const
const ENTITY_BLOG_POST = 'BlogPost' as const

const PAGE_SIZE = 25

export async function GET(req: Request) {
   const actor = await requirePermission(req, CONTRACT_BLOGS, READ_ACCESS)
   if (!actor) return forbidden()
   /* Authors bootstrap from the administrator: without this, a fresh
      install returns an empty author list and the editor can never save.
      Only an actor who passed the blogs check reaches it. */
   await ensureBlogAuthorForActor(actor.id)
   const url = new URL(req.url)
   const rawPage = Number(url.searchParams.get(CURRENT_PAGE_ARIA) ?? 1)
   const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1
   const query =
      url.searchParams.get(Q_HEADER)?.trim().slice(0, MAX_BLOG_SEARCH_LENGTH) ??
      ''
   const where = query
      ? {
           OR: [
              { title: { contains: query, mode: CASE_INSENSITIVE } },
              { slug: { contains: query, mode: CASE_INSENSITIVE } },
           ],
        }
      : {}
   const [total, posts, authors] = await Promise.all([
      prisma.blog.count({ where }),
      prisma.blog.findMany({
         where,
         include: { author: { select: { name: true } } },
         orderBy: [{ updatedAt: SORT_DESCENDING }, { slug: SORT_ASCENDING }],
         skip: (page - 1) * PAGE_SIZE,
         take: PAGE_SIZE,
      }),
      prisma.author.findMany({
         select: { id: true, name: true, email: true },
         orderBy: [{ name: SORT_ASCENDING }, { email: SORT_ASCENDING }],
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

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, CONTRACT_BLOGS, WRITE_ACCESS)
   if (!actor) return forbidden()
   try {
      const input = blogInputSchema.parse(await req.json())
      const post = await prisma.$transaction(async (tx) => {
         const created = await tx.blog.create({
            data: toBlogWriteData(input),
         })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: ACTION_BLOG_POST_CREATE,
            entityType: ENTITY_BLOG_POST,
            entityId: created.slug,
            metadata: {
               after: {
                  slug: created.slug,
                  title: created.title,
                  image: created.image ?? null,
                  description: created.description ?? null,
                  content: created.content ?? null,
                  isPublished: created.isPublished ?? null,
                  publishedAt:
                     created.publishedAt instanceof Date
                        ? created.publishedAt.toISOString()
                        : (created.publishedAt ?? null),
                  categories: created.categories ?? [],
                  keywords: created.keywords ?? [],
                  authorId: created.authorId ?? null,
               },
            },
         })
         return created
      })
      revalidateBlogPaths(post.slug)
      return NextResponse.json(post, { status: 201 })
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

export const POST = withBrowserMutationReceipt(POSTImpl)
