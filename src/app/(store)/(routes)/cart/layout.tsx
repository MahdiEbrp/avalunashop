import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import type { Metadata } from 'next'
import { getTranslations } from 'next-intl/server'

export async function generateMetadata(): Promise<Metadata> {
   const t = await getTranslations(MESSAGE_NAMESPACE.cart)
   return { title: t('title'), description: t('description') }
}

export default function CartLayout({
   children,
}: Readonly<{ children: React.ReactNode }>) {
   return children
}
