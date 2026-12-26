import { NotFoundContent } from '@/components/layout/not-found-content'
import { StorefrontShell } from '@/components/layout/storefront-shell'
import { loadNotFoundExtras } from '@/lib/not-found-extras'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.notFound)
   return { title: t('metaTitle') }
}

/**
 * Global 404 for unmatched URLs. Next renders this file inside the root
 * layout only — an unknown path never enters the `(store)` route group —
 * so the storefront shell (header/nav, footer, mobile nav) is rendered
 * here explicitly; otherwise this would be the one shop screen with no
 * menu or footer. Missing products/posts hit `(store)/not-found.tsx`
 * instead, and missing admin rows hit the admin segment's own boundary,
 * so the shell is never doubled and never leaks into the panel.
 */
export default async function NotFound() {
   const extras = await loadNotFoundExtras()

   return (
      <StorefrontShell>
         <NotFoundContent extras={extras} />
      </StorefrontShell>
   )
}
