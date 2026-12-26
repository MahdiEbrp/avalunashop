import { requireAdminPagePermission } from '@/lib/require-admin-page'

/**
 * Section gate for every page under `/admin/brands`.
 *
 * The proxy only proves a live admin token; whether this administrator may
 * see the `brands` section is decided here, against the matrix in
 * `lib/permissions.ts`, before any page in the section renders its data.
 * Guarding the layout rather than each page keeps a future page in this
 * section guarded by construction.
 */
export default async function BrandsLayout({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   await requireAdminPagePermission('brands')
   return children
}
