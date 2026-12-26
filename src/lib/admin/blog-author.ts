import type { Prisma } from '@/generated/prisma/client'
import { isUniqueConflict } from '@/lib/admin/blog-utils'
import prisma from '@/lib/prisma'

/**
 * Blog authors bootstrap themselves from the signed-in administrator.
 *
 * `Blog.authorId` is a required foreign key into `Author`, but nothing in
 * the panel, the API or the install wizard ever created an `Author` row —
 * on a fresh install the editor's required نویسنده dropdown was empty and
 * ذخیرهٔ مقاله stayed disabled forever. The blog was unusable until someone
 * inserted a row by hand.
 *
 * The fix is to derive the author from the administrator who is already
 * allowed to blog: when an actor who passed the `blogs` permission check
 * opens the editor (or lists posts through the API), make sure an `Author`
 * exists for them, keyed by their email. It runs for every such actor, not
 * only when the table is empty, so each staff blogger can publish under
 * their own name instead of whoever happened to be created first. Callers
 * must do the permission check first — this module creates rows, so it is
 * never reachable from an anonymous or customer request.
 *
 * `Author.email` is required and unique, so an administrator with no email
 * on file (phone-only sign-in) gets `null` back and the editor keeps its
 * existing "no author yet" helper text rather than inventing a fake
 * address that mail could later be sent to. `Author.phone` is unique too:
 * if another author already holds the actor's phone, the phone is omitted
 * instead of failing — the byline matters, the phone copy does not.
 */

export interface BlogAuthorIdentity {
   email: string | null | undefined
   name?: string | null
   phone?: string | null
}

export interface EnsuredBlogAuthor {
   id: string
   name: string | null
   email: string
}

/* The app client is built with a global `omit` (otpHash and friends),
   which `Prisma.TransactionClient` does not reflect, so the root and
   transaction delegates are not mutually assignable even though both run
   the same queries. Accept either and narrow to the two calls used. */
type AuthorClient =
   | Pick<Prisma.TransactionClient, 'author'>
   | { author: typeof prisma.author }

interface AuthorDelegate {
   findUnique(args: {
      where: { email: string }
      select: { id: true; name: true; email: true }
   }): Promise<EnsuredBlogAuthor | null>
   findUnique(args: {
      where: { phone: string }
      select: { id: true }
   }): Promise<{ id: string } | null>
   create(args: {
      data: { email: string; name: string | null; phone: string | null }
      select: { id: true; name: true; email: true }
   }): Promise<EnsuredBlogAuthor>
}

const authorSelect = { id: true, name: true, email: true } as const

/**
 * Ensure an `Author` row for one identity, on the given client.
 *
 * Split from the actor lookup so the install wizard can seed the owner's
 * author inside its transaction. Inside a transaction a unique-violation
 * poisons every later statement, so the phone holder is checked *before*
 * inserting rather than recovered from afterwards; the `P2002` catch below
 * is for the runtime path, where two concurrent editor loads can race the
 * same insert outside any transaction.
 */
export async function ensureBlogAuthor(
   client: AuthorClient,
   identity: BlogAuthorIdentity
): Promise<EnsuredBlogAuthor | null> {
   const email = identity.email?.trim().toLowerCase()
   if (!email) return null
   const author = client.author as unknown as AuthorDelegate

   const existing = await author.findUnique({
      where: { email },
      select: authorSelect,
   })
   if (existing) return existing

   const name = identity.name?.trim() || null
   const phone = identity.phone?.trim() || null
   /* Omit a phone another author already holds; copying it would fail the
      unique index and take the whole editor down with it. */
   const phoneHolder = phone
      ? await author.findUnique({
           where: { phone },
           select: { id: true },
        })
      : null
   const data = { email, name, phone: phoneHolder ? null : phone }

   try {
      return await author.create({ data, select: authorSelect })
   } catch (error) {
      if (!isUniqueConflict(error)) throw error
      /* A concurrent request created this author first — that row is the
         answer. If the conflict was the phone (claimed between the check
         above and the insert), retry once without it. */
      const raced = await author.findUnique({
         where: { email },
         select: authorSelect,
      })
      if (raced) return raced
      if (!data.phone) throw error
      return author.create({
         data: { ...data, phone: null },
         select: authorSelect,
      })
   }
}

/**
 * Ensure the author row for an administrator who has already passed the
 * `blogs` permission check. The identity is re-read from `User` so the
 * byline carries the current name, not whatever a token claims.
 */
export async function ensureBlogAuthorForActor(
   actorId: string
): Promise<EnsuredBlogAuthor | null> {
   const user = await prisma.user.findUnique({
      where: { id: actorId },
      select: { email: true, name: true, phone: true },
   })
   if (!user) return null
   return ensureBlogAuthor(prisma, user)
}
