const API_ADMIN_UPLOADS_BLOB_PATH = '/api/admin/uploads/blob' as const

/**
 * The address Vercel calls back on once a browser upload finishes.
 *
 * It must be this deployment, not whatever `Host` the request carries: the
 * callback is the one leg of the flow with no session, so it is pinned to the
 * configured origin. A branch preview without `NEXT_PUBLIC_URL` falls back to
 * the request's own origin, which is that preview.
 */
export function callbackUrl(req: Request): string {
   const configured = process.env.NEXT_PUBLIC_URL?.trim()
   const base = configured || new URL(req.url).origin

   return new URL(API_ADMIN_UPLOADS_BLOB_PATH, base).toString()
}
