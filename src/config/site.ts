import { resolveSiteUrl } from '@/lib/site-url'
import messages from '@/message/fa.json'
import { createTranslator } from 'next-intl'

const siteT = createTranslator({ locale: 'fa', messages, namespace: 'site' })

/* Resolved once from `NEXT_PUBLIC_URL` (fallback: the Vercel deployment) so
   metadata, share cards and structured data all agree on the origin. */
const siteUrl = resolveSiteUrl()

const config = {
   name: siteT('name'),
   url: siteUrl,
   description: siteT('description'),
   /* Public contact and social details are owner-managed store content, not guessed defaults. */
   links: { site: siteUrl },
}

export default config
