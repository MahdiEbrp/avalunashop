import { resolveSiteUrl } from '@/lib/site-url'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'

const PERSIAN_LANGUAGE = 'fa' as const
const MESSAGE_NAMESPACE_SITE = 'site' as const
const CONTRACT_NAME = 'name' as const
const CONTRACT_DESCRIPTION = 'description' as const

const siteT = createTranslator({
   locale: PERSIAN_LANGUAGE,
   messages,
   namespace: MESSAGE_NAMESPACE_SITE,
})

/* Resolved once from `NEXT_PUBLIC_URL` (fallback: the Vercel deployment) so
   metadata, share cards and structured data all agree on the origin. */
const siteUrl = resolveSiteUrl()

const config = {
   name: siteT(CONTRACT_NAME),
   url: siteUrl,
   description: siteT(CONTRACT_DESCRIPTION),
   /* Public contact and social details are owner-managed store content, not guessed defaults. */
   links: { site: siteUrl },
}

export default config
