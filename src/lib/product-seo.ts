import {
   MAX_PRODUCT_SLUG_LENGTH,
   isValidProductSlug,
   productPath,
   productSlug,
   trimTrailingHyphens,
} from '@/lib/product-url'
import { absoluteUrl } from '@/lib/site-url'
import type { Metadata } from 'next'
import { z } from 'zod'

const HYPHEN_SEPARATOR = '-' as const
const WEBSITE = 'website' as const

/** Search engines truncate around here; the form counter shows the same cap. */
export const MAX_SEO_TITLE_LENGTH = 120
export const MAX_SEO_DESCRIPTION_LENGTH = 320

export const INVALID_PRODUCT_SLUG = 'INVALID_PRODUCT_SLUG' as const
export const PRODUCT_SLUG_TAKEN = 'PRODUCT_SLUG_TAKEN' as const

/* An empty SEO override means "fall back to title/description", which is the
   NULL state — never store '' and make every reader re-check for it. */
const optionalSeoText = (max: number) =>
   z
      .string()
      .trim()
      .max(max)
      .nullable()
      .optional()
      /* `undefined` must survive: on PATCH it means "leave untouched", and
         collapsing it to null would clear the override on every save. */
      .transform((value) => (value === undefined ? undefined : value || null))

/**
 * Slug + SEO fields, shared verbatim by the create route, the patch route
 * and the wizard schema so the three can never drift apart. The slug's
 * *format* is deliberately not a zod refine: a refine collapses into the
 * routes' generic `INVALID_PRODUCT`, while the admin needs the named
 * `INVALID_PRODUCT_SLUG` / `PRODUCT_SLUG_TAKEN` answers (see
 * `resolveProductSlugForWrite`). An empty slug stays empty here — it is the
 * "generate from the title" instruction, resolved at write time.
 */
export const productSeoFields = {
   slug: z.string().trim().max(MAX_PRODUCT_SLUG_LENGTH).nullable().optional(),
   seoTitle: optionalSeoText(MAX_SEO_TITLE_LENGTH),
   seoDescription: optionalSeoText(MAX_SEO_DESCRIPTION_LENGTH),
}

/** The same overrides without the slug, for categories and brands. */
export const catalogSeoFields = {
   seoTitle: optionalSeoText(MAX_SEO_TITLE_LENGTH),
   seoDescription: optionalSeoText(MAX_SEO_DESCRIPTION_LENGTH),
}

export type ProductSlugLookup = (
   slug: string
) => Promise<{ id: string } | null | undefined>

export type ProductSlugResolution =
   | { ok: true; slug: string }
   | {
        ok: false
        code: typeof INVALID_PRODUCT_SLUG | typeof PRODUCT_SLUG_TAKEN
     }

/* Auto-generated slugs de-duplicate with `-2`, `-3`, … A title shared by
   more products than this is a data problem, not a slug problem; the bound
   keeps a pathological catalogue from turning one save into a scan. */
const MAX_AUTO_SLUG_ATTEMPTS = 100
const FIRST_AUTO_SLUG_SUFFIX = 2

function autoSlugCandidate(base: string, attempt: number): string {
   if (attempt === 0) return base
   const suffix = `${HYPHEN_SEPARATOR}${attempt + FIRST_AUTO_SLUG_SUFFIX - 1}`
   /* Code-point truncation, matching `productSlug`. */
   const head = trimTrailingHyphens(
      // eslint-disable-next-line @typescript-eslint/no-misused-spread -- Code points, as in `productSlug`.
      [...base].slice(0, MAX_PRODUCT_SLUG_LENGTH - suffix.length).join('')
   )
   return `${head}${suffix}`
}

/**
 * Decide the slug a product write stores.
 *
 * - Explicit slug: format-validated, then normalised through `productSlug`
 *   (Arabic letter variants, Latin case) so what is stored is exactly what
 *   the canonical URL will carry. A slug owned by another product is a
 *   named conflict the admin can fix — never silently suffixed, because the
 *   admin typed that URL on purpose.
 * - Empty/missing slug: generated from the title with the same Persian
 *   slugifier the storefront URLs have always used, de-duplicated with a
 *   numeric suffix instead of failing a save the admin never asked to
 *   collide. Keeping one's own slug (the edit-form round-trip) is not a
 *   conflict.
 *
 * The lookup is a pre-flight only: a concurrent save can still win the race,
 * which is why the routes also map the unique index's P2002 to the same
 * `PRODUCT_SLUG_TAKEN` answer.
 */
export async function resolveProductSlugForWrite(input: {
   title: string
   slug?: string | null
   excludeProductId?: string
   lookup: ProductSlugLookup
}): Promise<ProductSlugResolution> {
   const requested = input.slug?.trim() ?? ''

   if (requested) {
      if (!isValidProductSlug(requested)) {
         return { ok: false, code: INVALID_PRODUCT_SLUG }
      }
      const slug = productSlug(requested)
      const clash = await input.lookup(slug)
      if (clash && clash.id !== input.excludeProductId) {
         return { ok: false, code: PRODUCT_SLUG_TAKEN }
      }
      return { ok: true, slug }
   }

   const base = productSlug(input.title)
   for (let attempt = 0; attempt < MAX_AUTO_SLUG_ATTEMPTS; attempt += 1) {
      const candidate = autoSlugCandidate(base, attempt)
      const clash = await input.lookup(candidate)
      if (!clash || clash.id === input.excludeProductId) {
         return { ok: true, slug: candidate }
      }
   }
   return { ok: false, code: PRODUCT_SLUG_TAKEN }
}

/**
 * Strip a trailing shop-brand suffix from an SEO title. The root layout's
 * title template already appends «| آوالونا شاپ», so a stored seoTitle that
 * also ends with the brand rendered «… | آوالوناشاپ | آوالونا شاپ».
 */
const SHOP_BRAND_NAMES = ['آوالونا شاپ', 'آوالوناشاپ']
const TITLE_SEPARATORS = ['|', '-', '–', '—', ':']

export function stripShopBrandSuffix(title: string): string {
   let result = title.trim()
   for (;;) {
      const brand = SHOP_BRAND_NAMES.find((name) => result.endsWith(name))
      if (!brand) return result
      const head = result.slice(0, -brand.length).trimEnd()
      const separator = TITLE_SEPARATORS.find((sep) => head.endsWith(sep))
      if (!separator) return result
      const stripped = head.slice(0, -separator.length).trim()
      if (!stripped) return result
      result = stripped
   }
}

export interface ProductSeoSource {
   id: string
   title: string
   description?: string | null
   slug?: string | null
   seoTitle?: string | null
   seoDescription?: string | null
   keywords?: string[]
   images?: string[]
}

/**
 * Storefront metadata for one product: SEO overrides win, title/description
 * are the fallback, and the canonical (and Open Graph) URL carries the
 * stored slug when one is set. Kept pure so the fallback rules are testable
 * without rendering the PDP.
 */
export function buildProductMetadata(product: ProductSeoSource): Metadata {
   const title = stripShopBrandSuffix(product.seoTitle?.trim() || product.title)
   const description =
      product.seoDescription?.trim() || product.description || undefined
   const canonical = absoluteUrl(
      productPath(product.id, product.title, product.slug)
   )
   return {
      title,
      description,
      keywords: product.keywords,
      alternates: { canonical },
      openGraph: {
         url: canonical,
         title,
         description,
         images: product.images,
         type: WEBSITE,
      },
   }
}
