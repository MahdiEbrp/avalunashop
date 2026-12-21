import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'
import { ImageResponse } from 'next/og'

export const alt = messages.openGraph.alt
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

const WORDMARK_KEY = 'wordmark'
const t = createTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages,
   namespace: MESSAGE_NAMESPACE.openGraph,
})

export default function OpenGraphImage() {
   return new ImageResponse(<div>{t(WORDMARK_KEY)}</div>, size)
}
