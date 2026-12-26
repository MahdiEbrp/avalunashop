import { NotFoundContent } from '@/components/layout/not-found-content'
import { loadNotFoundExtras } from '@/lib/not-found-extras'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.notFound)
   return { title: t('metaTitle') }
}

/**
 * Storefront 404 for `notFound()` thrown inside the shop (a deleted
 * product, an unpublished magazine post). The `(store)` layout already
 * supplies header/nav and footer around this boundary, so only the
 * recovery card renders here. Unmatched URLs never reach this file;
 * the root `not-found.tsx` handles those with the same card and shell.
 */
export default async function StoreNotFound() {
   const extras = await loadNotFoundExtras()

   return <NotFoundContent extras={extras} />
}
