/** Technical UI contracts shared by the storefront's layout, home and product modules. */
export const STORE_LOCALE = 'fa-IR'
export const PERSIAN_SEGMENTER_LOCALE = 'fa'
export const GRAPHEME_GRANULARITY = 'grapheme'
export const EMPTY_CONTENT_ICON = 'none'
export const DISMISSED_SESSION_VALUE = '1'
export const COUNT_PLACEHOLDER = '{count}'
export const QUERY_PLACEHOLDER = '{query}'
const CSS_PERCENT_UNIT = '%'
export const formatSoldPercentage = (soldPercent: number) =>
   `${soldPercent}${CSS_PERCENT_UNIT}`
export const BREADCRUMB_KEY_SEPARATOR = '-'
export const CURRENT_PAGE_ARIA_VALUE = 'page'
export const CART_POPOVER_CLOSE_DELAY_MS = 120
export const PROMO_CLOCK_INTERVAL_MS = 60_000
export const FOOTER_WIDE_COLUMN_THRESHOLD = 3
export const SEARCH_MIN_QUERY_LENGTH = 2
export const DISCOUNT_PERCENT_MAX = 100
export const EXPERT_REVIEW_SCORE_MAX = 10
export const DATE_PART_NUMERIC = 'numeric'
export const DATE_MONTH_LONG = 'long'
export const ARTICLE_FEATURED_SIZES = '(min-width: 1024px) 50vw, 100vw'
export const ARTICLE_STANDARD_SIZES =
   '(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw'
export const IMAGE_LOADING_EAGER = 'eager'
export const IMAGE_LOADING_LAZY = 'lazy'
export const IMAGE_PRIORITY_HIGH = 'high'
export const IMAGE_PRIORITY_AUTO = 'auto'
export const FOOTER_SINGLE_COLUMN_CLASS = 'sm:grid-cols-1'
export const FOOTER_TWO_COLUMN_CLASS = 'sm:grid-cols-2'
export const PRODUCT_SPEC_KEYS = {
   brand: 'brand',
   availability: 'availability',
   delivery: 'delivery',
} as const
export const DELIVERY_TAG_VARIANTS = { tag: 'tag', row: 'row' } as const
export const STOREFRONT_MESSAGE_NAMESPACE = {
   cityModal: 'cityModal',
   appInstall: 'appInstall',
   miniCart: 'miniCart',
   footer: 'footer',
   storeNav: 'storeNav',
   promoTop: 'promoTop',
   productDetail: 'productDetail',
   pdp: 'pdp',
   storefrontAssets: 'storefrontAssets',
} as const
