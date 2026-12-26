import { Breadcrumb } from '@/components/product/breadcrumb'
import { BuyBox } from '@/components/product/buy-box'
import { ExpertReviewSection } from '@/components/product/expert-review-section'
import { KeySpecsSummary } from '@/components/product/key-specs-summary'
import { MobileProductTopBar } from '@/components/product/mobile-product-top-bar'
import { OtherSellersList } from '@/components/product/other-sellers-list'
import { ProductImageGallery } from '@/components/product/product-image-gallery'
import { ProductQASection } from '@/components/product/product-qa-section'
import { ProductSectionTabs } from '@/components/product/product-section-tabs'
import { ProductTitleBlock } from '@/components/product/product-title-block'
import { SellerInfoCard } from '@/components/product/seller-info-card'
import { StickyMobileBuyBar } from '@/components/product/sticky-mobile-buy-bar'
import { TechSpecsTable } from '@/components/product/tech-specs-table'
import { UserReviewsSection } from '@/components/product/user-reviews-section'
import { VariantImageProvider } from '@/components/product/variant-image-context'
import {
   type PdpVariant,
   type VariantOptionInput,
   VariantPurchase,
} from '@/components/product/variant-purchase'
import { WishlistHeart } from '@/components/product/wishlist-heart'
import { buildSpecGroups } from '@/lib/attributes'
import prisma from '@/lib/prisma'
import { categorySpecTitles } from '@/lib/product-category-assignment'
import { buildProductMetadata } from '@/lib/product-seo'
import { getRatingSummaries } from '@/lib/ratings'
import {
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import { variantTitleOf } from '@/lib/variants'
import hardcodeMessages from '@/message/fa.json'
import type { Metadata } from 'next'
import { createTranslator as createRuntimeTranslator } from 'next-intl'
import { getTranslations } from 'next-intl/server'
import { notFound } from 'next/navigation'

import { DescriptionDisclosure } from './components/description-disclosure'
import { ProductExtras } from './components/product-extras'

const PUBLISHED_2 = 'PUBLISHED' as const
const IF_ENTRIES_LENGTH_BREAK_12 = 12
const SORT_ASCENDING = 'asc' as const
const SPECS_OTHER_GROUP = 'specsOtherGroup' as const
const SPECS_YES = 'specsYes' as const
const SPECS_NO = 'specsNo' as const
const SPECS_MULTI_SEPARATOR = 'specsMultiSeparator' as const
const MOBILE_SHARE_ARIA = 'mobileShareAria' as const
const MOBILE_BACK_ARIA = 'mobileBackAria' as const
const ROOT_PATH = '/' as const
const PRODUCTS = '/products' as const
const GALLERY_ZOOM_ARIA = 'galleryZoomAria' as const
const GALLERY_PREV_ARIA = 'galleryPrevAria' as const
const GALLERY_NEXT_ARIA = 'galleryNextAria' as const
const BRAND = 'brand' as const
const TECH_BRAND = 'techBrand' as const
const AVAILABILITY = 'availability' as const
const TECH_AVAILABILITY = 'techAvailability' as const
const IN_STOCK = 'inStock' as const
const OUT_OF_STOCK = 'outOfStock' as const
const DELIVERY = 'delivery' as const
const TECH_DELIVERY = 'techDelivery' as const
const TECH_FAST_DELIVERY = 'techFastDelivery' as const
const TECH_STANDARD_DELIVERY = 'techStandardDelivery' as const
const SELLER_NAME = 'sellerName' as const
const POLICY_TERMS = 'policyTerms' as const
const TERMS = '/terms' as const
const POLICY_RETURNS = 'policyReturns' as const
const RETURNS = '/returns' as const
const POLICY_SHIPPING = 'policyShipping' as const
const SHIPPING = '/shipping' as const
const POLICY_HELP = 'policyHelp' as const
const STRING_LABEL_PDP_T_POLICY_HEL = '/faq' as const
const SPECS = 'specs' as const
const TAB_SPECS = 'tabSpecs' as const
const REVIEWS = 'reviews' as const
const TAB_REVIEWS = 'tabReviews' as const
const STRING_ID_QA_LABEL_PDP_T = 'qa' as const
const TAB_QA = 'tabQA' as const
const EXPERT_TITLE = 'expertTitle' as const
const EXPERT_PROS = 'expertPros' as const
const EXPERT_CONS = 'expertCons' as const
const EXPERT_VERDICT = 'expertVerdict' as const
const SPECS_TITLE = 'specsTitle' as const
const GENERAL_GROUP = 'generalGroup' as const
const TECH_CATEGORY = 'techCategory' as const
const QA_TITLE = 'qaTitle' as const
const QA_EMPTY_TITLE = 'qaEmptyTitle' as const
const QA_EMPTY_DESCRIPTION = 'qaEmptyDescription' as const
const QA_ASK = 'qaAsk' as const
/* Filled preset specs promoted into the key-specs grid, in this order. */
const SPEC_HIGHLIGHT_KEYS = [
   'material',
   'leg_type',
   'season',
   'thickness',
   'foot_size',
   'authenticity',
] as const
const MAX_SPEC_HIGHLIGHTS = 3

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_store_routes_products_productId_product_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const dynamic = 'force-dynamic'

interface Props {
   params: Promise<{ productId: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
   const [{ productId }, t] = await Promise.all([
      params,
      getTranslations(MESSAGE_NAMESPACE.productDetail),
   ])
   const product = await prisma.product.findFirst({
      where: { id: productId, status: PUBLISHED_2 },
      select: {
         title: true,
         description: true,
         slug: true,
         seoTitle: true,
         seoDescription: true,
         keywords: true,
         images: true,
      },
   })

   if (!product) return { title: t('notFoundTitle') }

   /* SEO overrides win over title/description; the canonical carries the
      stored slug (title-derived until one is stored). */
   return buildProductMetadata({ id: productId, ...product })
}

const faDigits = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

/** Scalar key/value pairs from the free-form `metadata` JSON column. */
function metadataSpecs(metadata: unknown): { label: string; value: string }[] {
   if (metadata === null || typeof metadata !== 'object') return []
   const entries: { label: string; value: string }[] = []
   for (const [key, value] of Object.entries(metadata)) {
      if (entries.length >= IF_ENTRIES_LENGTH_BREAK_12) break
      if (
         typeof value === 'string' ||
         typeof value === 'number' ||
         typeof value === 'boolean'
      ) {
         entries.push({ label: key, value: String(value) })
      }
   }
   return entries
}

/**
 * The legacy rows to render, if any, plus the warning that says why.
 *
 * Flag it rather than pass it through silently: a product served from the
 * legacy column is a product the migration has not reached yet, and on a
 * catalogue of thousands that count is the only way to know whether the script
 * finished. `warn`, not `error` — the page renders correctly.
 *
 * Hoisted out of the page component for the sonar complexity budget, not for
 * reuse: the branch is one `if` and one `console.warn`, but the page function
 * was already at the ceiling.
 */
function legacySpecsFor(
   productId: string,
   metadata: unknown,
   attributeGroups: unknown[]
): { label: string; value: string }[] {
   if (attributeGroups.length > 0) return []

   const specs = metadataSpecs(metadata)

   if (specs.length > 0) {
      const formatPdpProductLine177 = () => {
         const formatted =
            `[pdp] product ${productId} renders ${specs.length} spec row(s) from legacy metadata; run scripts/migrate-product-metadata.ts` as const
         return formatted
      }
      console.warn(formatPdpProductLine177())
   }

   return specs
}

export default async function Product({
   params,
}: Readonly<{
   params: Promise<{ productId: string }>
}>) {
   const { productId } = await params
   const [t, pdpT] = await Promise.all([
      getTranslations(MESSAGE_NAMESPACE.productDetail),
      getTranslations(MESSAGE_NAMESPACE.pdp),
   ])

   const product = await prisma.product.findFirst({
      where: { id: productId, status: PUBLISHED_2 },
      include: {
         brand: true,
         categories: true,
         /* Variant axes + variants + attribute values: the PDP renders the
            spec table and (next phase) the option pickers from these. */
         options: {
            orderBy: { sortOrder: SORT_ASCENDING },
            include: { values: { orderBy: { sortOrder: SORT_ASCENDING } } },
         },
         variants: {
            orderBy: { sortOrder: SORT_ASCENDING },
            include: {
               optionValues: {
                  include: { optionValue: { include: { option: true } } },
               },
            },
         },
         attributeValues: {
            orderBy: { id: SORT_ASCENDING },
            /* Only what the definition says is public: a deactivated
               definition (`isActive: false`) is one the admin retired, and
               `showOnProductPage: false` means it is an internal field. Both
               used to render, so an attribute switched off in the panel kept
               appearing on the product page. Filtering here rather than in
               `buildSpecGroups` keeps the storefront contract in the query that
               owns it. */
            where: {
               definition: { isActive: true, showOnProductPage: true },
            },
            /* `definition.group` is what turns the spec table from one box per
               attribute into real sections. */
            include: {
               definition: { include: { group: true } },
               option: true,
            },
         },
      },
   })

   if (!product) notFound()

   const ratingSummaries = await getRatingSummaries([product.id])
   const rating = ratingSummaries.get(product.id) ?? null
   const primaryCategory = product.categories[0]
   /* Specs list every category the admin selected, ancestors included:
      storage keeps only the deepest per branch, so the stored rows alone
      under-report what was ticked. The full tree resolves the paths. */
   const specCategoryTitles =
      product.categories.length > 0
         ? categorySpecTitles(
              product.categories,
              await prisma.category.findMany({
                 select: { id: true, title: true, parentId: true },
              })
           )
         : []

   /* Variant products swap the static buy box for the picker-driven purchase
      unit; the axes and rows below are its serialisable props. */
   const hasVariants = product.options.length > 0 && product.variants.length > 0
   const variantOptions: VariantOptionInput[] = product.options.map(
      (option) => ({
         id: option.id,
         label: option.title,
         values: option.values.map((value) => ({
            id: value.id,
            label: value.value,
            hex: value.colorCode ?? undefined,
         })),
      })
   )
   const variantRows: PdpVariant[] = product.variants.map((variant) => ({
      id: variant.id,
      isAvailable: variant.isAvailable,
      stock: variant.stock,
      price: variant.price,
      discount: variant.discount,
      image: variant.image,
      title: variantTitleOf(
         variant.optionValues.map((line) => line.optionValue)
      ),
      values: Object.fromEntries(
         variant.optionValues.map((line) => [
            line.optionValue.optionId,
            line.optionValue.id,
         ])
      ),
   }))

   const buyBoxProduct = {
      id: product.id,
      title: product.title,
      description: product.description,
      price: product.price,
      discount: product.discount,
      images: product.images,
      isAvailable: product.isAvailable,
      isFastDelivery: product.isFastDelivery,
      stock: product.stock,
   }
   /* Attribute values are the primary spec source; the legacy free-form
      `metadata` JSON only fills «سایر مشخصات» while no attributes exist.
      See `scripts/migrate-product-metadata.ts` — this fallback is the reason
      that script exists, and it is why a product with only metadata cannot be
      filtered, cannot be required, and never appears in the facet sidebar. */
   const attributeGroups = buildSpecGroups(product.attributeValues, {
      other: pdpT(SPECS_OTHER_GROUP),
      booleanLabels: [pdpT(SPECS_YES), pdpT(SPECS_NO)],
      multiSeparator: pdpT(SPECS_MULTI_SEPARATOR),
   })
   /* Only filled specs exist in attributeGroups, so highlights can never
      advertise a spec the admin left blank. */
   const specHighlights = SPEC_HIGHLIGHT_KEYS.flatMap((key) =>
      attributeGroups.flatMap((group) =>
         group.rows.filter((row) => row.key === key)
      )
   )
      .slice(0, MAX_SPEC_HIGHLIGHTS)
      .map((row) => ({
         key: row.key ?? row.label,
         label: row.label,
         value: row.value,
      }))
   const extraSpecs = legacySpecsFor(
      product.id,
      product.metadata,
      attributeGroups
   )

   const formatProductsCategoryLine321 = () => {
      const formatted =
         `/products?category=${encodeURIComponent(primaryCategory.title)}` as const
      return formatted
   }
   return (
      <div dir="rtl" className="pb-24 pt-14 md:pt-16 lg:pb-0 lg:pt-4">
         <MobileProductTopBar
            title={product.title}
            productId={product.id}
            shareLabel={pdpT(MOBILE_SHARE_ARIA)}
            backLabel={pdpT(MOBILE_BACK_ARIA)}
            wishlistLabel={t('addToWishlist')}
            removeWishlistLabel={t('removeFromWishlist')}
         />

         <Breadcrumb
            className="mb-3 hidden md:block"
            items={[
               { label: t('home'), href: ROOT_PATH },
               { label: t('shop'), href: PRODUCTS },
               ...(primaryCategory
                  ? [
                       {
                          label: primaryCategory.title,
                          href: formatProductsCategoryLine321(),
                       },
                    ]
                  : []),
               { label: product.title },
            ]}
         />

         {/* The gallery and the variant picker share one selection: picking a
            combination moves the photo. Scoped to this grid so nothing else on
            the page re-renders when a variant is chosen. */}
         <VariantImageProvider>
            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12 lg:gap-6">
               {/* Gallery */}
               <div className="lg:sticky lg:top-24 lg:col-span-4">
                  <ProductImageGallery
                     images={product.images}
                     alt={product.title}
                     emptyLabel={t('notFoundTitle')}
                     zoomLabel={pdpT(GALLERY_ZOOM_ARIA)}
                     previousLabel={pdpT(GALLERY_PREV_ARIA)}
                     nextLabel={pdpT(GALLERY_NEXT_ARIA)}
                  />
                  <ProductExtras product={product} />
               </div>

               {/* Center column: identity + promises */}
               <div className="flex min-w-0 flex-col gap-4 lg:col-span-5">
                  <div className="relative">
                     <ProductTitleBlock
                        brand={product.brand}
                        title={product.title}
                        rating={rating}
                        reviewsLabel={runtimeT('formatLine295', {
                           value0: faDigits.format(rating?.count ?? 0),
                        })}
                        reviewsHref="#reviews"
                        className="pe-12"
                     />
                     <WishlistHeart
                        productId={product.id}
                        className="absolute end-0 top-0 hidden h-10 w-10 md:inline-flex"
                     />
                  </div>

                  {product.description ? (
                     <DescriptionDisclosure text={product.description} />
                  ) : null}

                  <KeySpecsSummary
                     specs={[
                        ...(product.brand
                           ? [
                                {
                                   key: BRAND,
                                   label: pdpT(TECH_BRAND),
                                   value: product.brand.title,
                                },
                             ]
                           : []),
                        {
                           key: AVAILABILITY,
                           label: pdpT(TECH_AVAILABILITY),
                           value: product.isAvailable
                              ? pdpT(IN_STOCK)
                              : pdpT(OUT_OF_STOCK),
                        },
                        {
                           key: DELIVERY,
                           label: pdpT(TECH_DELIVERY),
                           value: product.isFastDelivery
                              ? pdpT(TECH_FAST_DELIVERY)
                              : pdpT(TECH_STANDARD_DELIVERY),
                        },
                        ...specHighlights,
                     ]}
                  />

                  <SellerInfoCard
                     sellerName={pdpT(SELLER_NAME)}
                     sellerLabel="فروشنده"
                     policies={[
                        { label: pdpT(POLICY_TERMS), href: TERMS },
                        { label: pdpT(POLICY_RETURNS), href: RETURNS },
                        { label: pdpT(POLICY_SHIPPING), href: SHIPPING },
                        {
                           label: pdpT(POLICY_HELP),
                           href: STRING_LABEL_PDP_T_POLICY_HEL,
                        },
                     ]}
                  />

                  {/* This storefront is single-vendor today; the list renders
                   itself only when real competing offers exist. */}
                  <OtherSellersList
                     offers={[]}
                     title={runtimeT('titleLine352')}
                     addLabel="افزودن به سبد"
                  />
               </div>

               {/* Buy box — variant products render the picker-driven unit */}
               {hasVariants ? (
                  <VariantPurchase
                     product={buyBoxProduct}
                     options={variantOptions}
                     variants={variantRows}
                     sellerName={pdpT(SELLER_NAME)}
                     className="lg:col-span-3"
                  />
               ) : (
                  <div className="lg:col-span-3">
                     <BuyBox
                        product={buyBoxProduct}
                        sellerName={pdpT(SELLER_NAME)}
                     />
                  </div>
               )}
            </div>
         </VariantImageProvider>

         <ProductSectionTabs
            className="mt-6"
            tabs={[
               { id: SPECS, label: pdpT(TAB_SPECS) },
               { id: REVIEWS, label: pdpT(TAB_REVIEWS) },
               { id: STRING_ID_QA_LABEL_PDP_T, label: pdpT(TAB_QA) },
            ]}
         />

         <div className="mt-4 flex flex-col gap-4">
            <ExpertReviewSection
               review={null}
               title={pdpT(EXPERT_TITLE)}
               prosLabel={pdpT(EXPERT_PROS)}
               consLabel={pdpT(EXPERT_CONS)}
               verdictLabel={pdpT(EXPERT_VERDICT)}
            />

            <TechSpecsTable
               title={pdpT(SPECS_TITLE)}
               groups={[
                  {
                     title: pdpT(GENERAL_GROUP),
                     rows: [
                        ...(product.brand
                           ? [
                                {
                                   label: pdpT(TECH_BRAND),
                                   value: product.brand.title,
                                },
                             ]
                           : []),
                        ...(specCategoryTitles.length > 0
                           ? [
                                {
                                   label: pdpT(TECH_CATEGORY),
                                   value: specCategoryTitles.join(
                                      runtimeT(
                                         'categories_map_category_cateLine415'
                                      )
                                   ),
                                },
                             ]
                           : []),
                        {
                           label: pdpT(TECH_AVAILABILITY),
                           value: product.isAvailable
                              ? pdpT(IN_STOCK)
                              : pdpT(OUT_OF_STOCK),
                        },
                        {
                           label: pdpT(TECH_DELIVERY),
                           value: product.isFastDelivery
                              ? pdpT(TECH_FAST_DELIVERY)
                              : pdpT(TECH_STANDARD_DELIVERY),
                        },
                     ],
                  },
                  ...attributeGroups,
                  ...(extraSpecs.length > 0
                     ? [{ title: pdpT(SPECS_OTHER_GROUP), rows: extraSpecs }]
                     : []),
               ]}
            />

            <UserReviewsSection productId={product.id} />

            <ProductQASection
               title={pdpT(QA_TITLE)}
               emptyTitle={pdpT(QA_EMPTY_TITLE)}
               emptyDescription={pdpT(QA_EMPTY_DESCRIPTION)}
               askLabel={pdpT(QA_ASK)}
               contactHref="/contact"
            />
         </div>

         {hasVariants ? null : <StickyMobileBuyBar product={buyBoxProduct} />}
      </div>
   )
}
