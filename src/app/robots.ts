import { absoluteUrl } from '@/lib/site-url'
import { MetadataRoute } from 'next'

const ROBOTS_ALL_AGENTS = '*' as const
const ROUTE_PUNCTUATION_PATH = '/' as const
const ROUTE_ADMIN_PATH = '/admin' as const
const ROUTE_API_PATH = '/api' as const
const ROUTE_PROFILE_PATH = '/profile' as const
const ROUTE_CHECKOUT_PATH = '/checkout' as const
const ROUTE_CART_PATH = '/cart' as const
const ROUTE_SITEMAP_XML_PATH = '/sitemap.xml' as const

export default function robots(): MetadataRoute.Robots {
   return {
      rules: {
         userAgent: ROBOTS_ALL_AGENTS,
         allow: ROUTE_PUNCTUATION_PATH,
         /* Account and checkout areas have nothing to index and must not be
            crawled with a session cookie attached. */
         disallow: [
            ROUTE_ADMIN_PATH,
            ROUTE_API_PATH,
            ROUTE_PROFILE_PATH,
            ROUTE_CHECKOUT_PATH,
            ROUTE_CART_PATH,
         ],
      },
      sitemap: absoluteUrl(ROUTE_SITEMAP_XML_PATH),
   }
}
