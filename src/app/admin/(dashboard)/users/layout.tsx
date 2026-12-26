import { requireAdminPagePermission } from '@/lib/require-admin-page'

/**
 * Section gate for every page under `/admin/users`.
 *
 * The proxy only proves a live admin token; whether this administrator may
 * see the `users` section is decided here, against the matrix in
 * `lib/permissions.ts`, before any page in the section renders its data.
 * Guarding the layout rather than each page keeps a future page in this
 * section guarded by construction.
 */
export default async function UsersLayout({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   await requireAdminPagePermission('users')
   return children
}
