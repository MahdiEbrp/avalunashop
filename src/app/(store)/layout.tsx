import { StorefrontShell } from '@/components/layout/storefront-shell'

/**
 * Storefront layout. The chrome itself lives in `StorefrontShell` so the
 * root 404 page — which renders outside this route group — can reuse the
 * exact same header, menu and footer instead of duplicating them.
 */
export default function StoreLayout({
   children,
}: Readonly<{
   children: React.ReactNode
}>) {
   return <StorefrontShell>{children}</StorefrontShell>
}
