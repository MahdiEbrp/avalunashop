import { requireAdminPagePermission } from '@/lib/require-admin-page'

/**
 * Section gate for every page under `/admin/shipping`.
 *
 * The proxy only proves a live admin token; whether this administrator may
 * see the `shipping-methods` section is decided against the matrix in
 * `lib/permissions.ts`. This layout is the second layer: Next renders a
 * layout and its page in parallel, so each server page also calls the
 * guard before querying — that in-page call is what keeps section data
 * out of a denied response's payload. The layout covers the section's
 * client pages and any future route added under it.
 */
export default async function ShippingLayout({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   await requireAdminPagePermission('shipping-methods')
   return children
}
