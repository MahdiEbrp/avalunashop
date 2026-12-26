/**
 * Admin-namespace refresh door.
 *
 * The admin refresh cookie is path-scoped to `/api/admin/auth` so it is
 * presented to this route and to admin logout (which must revoke it), but
 * not to the panel APIs. The rotation itself is the shared handler; the
 * `{ role: 'admin' }` body the client sends pins it to this namespace.
 */
export { POST } from '@/app/api/auth/refresh/route'
