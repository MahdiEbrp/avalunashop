/**
 * Real HTTP + PostgreSQL media lifecycle checks. CI supplies a disposable DB.
 * The provider object is deliberately NOT uploaded here: these checks exercise
 * persisted media metadata, permissions and usage without contacting Blob or
 * Cloudinary. Provider upload/registration needs separate sandbox credentials.
 */
import { randomUUID } from 'node:crypto'

import { check, dbQuery, mintToken, req, section } from './harness.mjs'

export async function checkMediaAcceptance({
   ownerCookie,
   customerId,
   productId,
}) {
   if (process.env.TEST_DISPOSABLE_DB !== '1') {
      throw new Error(
         'Media acceptance requires TEST_DISPOSABLE_DB=1 and a disposable PostgreSQL database'
      )
   }

   section('Media acceptance — live admin API and disposable PostgreSQL')
   const id = `e2e-media-${randomUUID()}`
   const url = `https://store1.public.blob.vercel-storage.com/avalunashop/${id}.png`
   const original = await dbQuery(
      'SELECT images FROM "Product" WHERE id = $1',
      [productId]
   )
   if (!original[0] || !customerId) {
      check('media fixtures exist', false, 'missing customer or product')
      return
   }

   /* This row simulates a *registered* upload, not the upload itself. It can
      never delete a provider object; no provider credentials are available. */
   await dbQuery(
      `INSERT INTO "MediaAsset" (id, provider, url, pathname, name, mime, bytes, "createdAt", "updatedAt")
       VALUES ($1, 'Blob', $2, $3, $4, 'image/png', 1024, NOW(), NOW())`,
      [id, url, `avalunashop/${id}.png`, `${id}.png`]
   )

   try {
      const path = `/api/admin/media/${encodeURIComponent(id)}`
      const readerToken = await mintToken(customerId, 'admin')
      const noRoleCookie = `admin-token=${readerToken}; admin-logged-in=true`
      const forbiddenRead = await req(path, { cookie: noRoleCookie })
      const forbiddenWrite = await req(path, {
         method: 'PATCH',
         cookie: noRoleCookie,
         body: { name: 'unauthorized.png' },
      })
      const forbiddenDelete = await req(path, {
         method: 'DELETE',
         cookie: noRoleCookie,
      })
      check(
         'media API denies read, update and delete for a valid admin token without media roles',
         [forbiddenRead, forbiddenWrite, forbiddenDelete].every(
            (r) => r.status === 403
         ),
         `${forbiddenRead.status}/${forbiddenWrite.status}/${forbiddenDelete.status}`
      )

      /* A catalogue editor can update metadata but cannot delete it. This
         temporary role belongs only to this suite's newly created customer. */
      await dbQuery(
         `INSERT INTO "UserRole" ("userId", "roleId") VALUES ($1, 'catalog')`,
         [customerId]
      )
      const editorPatch = await req(path, {
         method: 'PATCH',
         cookie: noRoleCookie,
         body: { alt: 'catalog editor' },
      })
      const editorDelete = await req(path, {
         method: 'DELETE',
         cookie: noRoleCookie,
      })
      const editorBulkDelete = await req('/api/admin/media/bulk', {
         method: 'POST',
         cookie: noRoleCookie,
         body: { action: 'delete', ids: [id] },
      })
      check(
         'catalog editor may update media but cannot delete it via either API',
         editorPatch.status === 200 &&
            editorDelete.status === 403 &&
            editorBulkDelete.status === 403,
         `${editorPatch.status}/${editorDelete.status}/${editorBulkDelete.status}`
      )

      const listed = await req(
         '/api/admin/media?source=blob&unused=1&includeVideos=1',
         {
            cookie: ownerCookie,
         }
      )
      check(
         'registered orphan appears in the owner unused filter',
         listed.status === 200 && listed.json?.assets?.some((a) => a.id === id),
         `${listed.status}`
      )
      const invalid = await req('/api/admin/media?source=bogus', {
         cookie: ownerCookie,
      })
      check(
         'invalid provider query returns 400',
         invalid.status === 400,
         `${invalid.status}`
      )

      const patch = await req(path, {
         method: 'PATCH',
         cookie: ownerCookie,
         body: {
            name: 'e2e-renamed.png',
            alt: 'تصویر آزمون',
            folder: 'product',
         },
      })
      const [saved] = await dbQuery(
         'SELECT name, alt, folder FROM "MediaAsset" WHERE id = $1',
         [id]
      )
      check(
         'PATCH updates media metadata in PostgreSQL',
         patch.status === 200 &&
            saved?.name === 'e2e-renamed.png' &&
            saved?.alt === 'تصویر آزمون' &&
            saved?.folder === 'product',
         `${patch.status}`
      )

      await dbQuery(
         'UPDATE "Product" SET images = ARRAY[$1]::text[] WHERE id = $2',
         [url, productId]
      )
      const used = await req(path, { cookie: ownerCookie })
      const blocked = await req(path, { method: 'DELETE', cookie: ownerCookie })
      check(
         'usage links to a real product and blocks unconfirmed deletion',
         used.status === 200 &&
            used.json?.usage?.some(
               (u) => u.kind === 'product' && u.id === productId
            ) &&
            blocked.status === 409,
         `${used.status}/${blocked.status}`
      )
      await dbQuery('UPDATE "Product" SET images = $1::text[] WHERE id = $2', [
         original[0].images,
         productId,
      ])

      const remove = await req('/api/admin/media/bulk', {
         method: 'POST',
         cookie: ownerCookie,
         body: { action: 'delete', ids: [id] },
      })
      const [softDeleted] = await dbQuery(
         'SELECT "deletedAt" FROM "MediaAsset" WHERE id = $1',
         [id]
      )
      const gone = await req(path, { cookie: ownerCookie })
      check(
         'bulk soft-delete persists and hides the record',
         remove.status === 200 &&
            remove.json?.updated === 1 &&
            Boolean(softDeleted?.deletedAt) &&
            gone.status === 404,
         `${remove.status}/${gone.status}`
      )
      const [audit] = await dbQuery(
         `SELECT count(*)::int AS count FROM "AuditLog" WHERE "entityId" = $1`,
         [id]
      )
      check('media writes leave audit records', Number(audit?.count) >= 2)
   } finally {
      await dbQuery(
         `DELETE FROM "UserRole" WHERE "userId" = $1 AND "roleId" = 'catalog'`,
         [customerId]
      )
      await dbQuery('UPDATE "Product" SET images = $1::text[] WHERE id = $2', [
         original[0].images,
         productId,
      ])
      await dbQuery('DELETE FROM "MediaAsset" WHERE id = $1', [id])
   }
}
