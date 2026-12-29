import { AmazingOffersSection } from '@/components/home/amazing-offers-section'
import { BrandStrip } from '@/components/home/brand-strip'
import { CategoryGrid } from '@/components/home/category-grid'
import { HeroSlider } from '@/components/home/hero-slider'
import { MagSection } from '@/components/home/mag-section'
import { ProductCarouselSection } from '@/components/home/product-carousel-section'
import { PromoBannerGrid } from '@/components/home/promo-banner-grid'
import { SeoTextBlock } from '@/components/home/seo-text-block'
import { ShortcutIcons } from '@/components/home/shortcut-icons'
import { TrustBenefits } from '@/components/home/trust-benefits'
import { HomeStoriesSkeleton } from '@/components/store/home-stories'
import { HomeStoriesSection } from '@/components/store/home-stories-section'
import { buildAmazingOffers } from '@/lib/amazing-offers'
import { bannerHref } from '@/lib/banner-link'
import { bannerLiveWhere } from '@/lib/banners'
import type { HomeSectionId } from '@/lib/content-schema'
import { selectHomeDiscounts } from '@/lib/home-discounts'
import { getHomeShortcutSettings } from '@/lib/home-shortcut-settings'
import { buildHomeShortcuts } from '@/lib/home-shortcuts'
import { soldPercent } from '@/lib/price'
import prisma from '@/lib/prisma'
import { VARIANT_CARD_INCLUDE, toProductSummary } from '@/lib/product-mapper'
import { getRatingSummaries } from '@/lib/ratings'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getSoldCounts } from '@/lib/sales'
import { getStorefrontCategories } from '@/lib/storefront-categories'
import {
   categoryHref,
   storefrontCategoryTree,
} from '@/lib/storefront-category-tree'
import { getStorefrontContent } from '@/lib/storefront-content'
import type {
   AmazingOffer,
   BrandItem,
   CategoryTile,
   HeroBanner,
   MagArticle,
   PromoBanner,
   ShortcutItem,
} from '@/types/home'
import { ArrowLeftIcon } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import { type ReactNode, Suspense } from 'react'

const PUBLISHED_2 = 'PUBLISHED' as const
const SORT_DESCENDING = 'desc' as const
const SORT_ASCENDING = 'asc' as const
const LIMIT_7 = 7
const LIMIT_12 = 12
const HERO = 'hero' as const
const PRODUCTS = '/products' as const
const SHORTCUTS = 'shortcuts' as const
const OFFERS = 'offers' as const
const DISCOUNTED_PRODUCTS = '#discounted-products' as const
const DISCOUNTED = 'discounted' as const
const PROMOS = 'promos' as const
const CATEGORIES = 'categories' as const
const CATEGORY_COUNT = 'categoryCount' as const
const NEW_ARRIVALS = 'newArrivals' as const
const BRANDS = 'brands' as const
const MAGAZINE = 'magazine' as const
const BLOG = '/blog' as const
const SEO_TITLE_SECTION_HEADING_S = 'seo' as const

export const revalidate = 60

export default async function Index() {
   const t = await getTranslations(MESSAGE_NAMESPACE.home)

   const [products, discountCandidates, categoryIndex, banners, brands, posts] =
      await Promise.all([
         prisma.product.findMany({
            where: { status: PUBLISHED_2, isAvailable: true },
            include: { brand: true, categories: true, ...VARIANT_CARD_INCLUDE },
            orderBy: { createdAt: SORT_DESCENDING },
            take: 10,
         }),
         prisma.product.findMany({
            where: {
               status: PUBLISHED_2,
               isAvailable: true,
               OR: [
                  { discount: { gt: 0 } },
                  {
                     variants: {
                        some: {
                           isAvailable: true,
                           stock: { gt: 0 },
                           discount: { gt: 0 },
                        },
                     },
                  },
               ],
            },
            include: { brand: true, categories: true, ...VARIANT_CARD_INCLUDE },
            orderBy: [{ createdAt: SORT_DESCENDING }, { id: SORT_ASCENDING }],
            take: 48,
         }),
         getStorefrontCategories(),
         prisma.banner.findMany({
            /* Placement is explicit now: HERO feeds the slider, PROMO the
               tile grid, CATEGORY renders on category listings. The
               schedule window is part of "live", not just the toggle. */
            where: {
               ...bannerLiveWhere(),
               placement: { in: ['HERO', 'PROMO'] },
            },
            select: {
               id: true,
               label: true,
               subtitle: true,
               ctaLabel: true,
               altText: true,
               placement: true,
               image: true,
               linkUrl: true,
               mobileImage: true,
               categories: { select: { title: true } },
            },
            orderBy: [
               { sortOrder: SORT_ASCENDING },
               { createdAt: SORT_ASCENDING },
            ],
            take: 12,
         }),
         prisma.brand.findMany({
            where: {
               products: { some: { status: PUBLISHED_2, isAvailable: true } },
            },
            select: { id: true, title: true, logo: true },
            orderBy: { title: SORT_ASCENDING },
            take: 12,
         }),
         prisma.blog.findMany({
            where: {
               isPublished: true,
               OR: [
                  { publishedAt: null },
                  { publishedAt: { lte: new Date() } },
               ],
            },
            orderBy: { createdAt: SORT_DESCENDING },
            take: 4,
            select: {
               slug: true,
               title: true,
               image: true,
               description: true,
               createdAt: true,
               publishedAt: true,
               categories: true,
               keywords: true,
               content: true,
               author: { select: { name: true } },
            },
         }),
      ])

   // Bounded discovery, not a claim of the largest discounts in the catalogue.
   const discountRows = selectHomeDiscounts(
      discountCandidates.map((product) => ({
         product,
         sale: toProductSummary(product),
      }))
   )
   const discounted = discountRows.map(({ product }) => product)
   const allIds = [
      ...new Set([...products, ...discounted].map((product) => product.id)),
   ]
   const [ratings, soldCounts] = await Promise.all([
      getRatingSummaries(allIds),
      getSoldCounts(discounted.map((product) => product.id)),
   ])

   /* Six highest resolved discount percentages in the bounded candidate pool. */
   const offers: AmazingOffer[] = buildAmazingOffers(
      discounted.map((product) => ({
         product,
         sale: toProductSummary(product, ratings.get(product.id)),
      })),
      soldCounts,
      soldPercent
   )

   const toBanner = (banner: (typeof banners)[number]) => ({
      id: banner.id,
      label: banner.label,
      subtitle: banner.subtitle,
      ctaLabel: banner.ctaLabel,
      altText: banner.altText,
      image: banner.image,
      mobileImage: banner.mobileImage,
      href: bannerHref(banner.linkUrl, banner.categories[0]?.title),
   })
   const heroBanners: HeroBanner[] = banners
      .filter((banner) => banner.placement === 'HERO')
      .slice(0, LIMIT_7)
      .map((banner) => toBanner(banner))

   const promoBanners: PromoBanner[] = banners
      .filter((banner) => banner.placement === 'PROMO')
      .slice(0, LIMIT_12)
      .map((banner) => toBanner(banner))

   // Homepage discovery shows roots, not a flat mix of every category level.
   // Counts/artwork come from the same request-scoped read as the header.
   const rootCategories = storefrontCategoryTree(categoryIndex)
   const categories = rootCategories.slice(0, LIMIT_12)

   const contentDocument = await getStorefrontContent()
   const categoryTiles: CategoryTile[] = categories.map((category) => ({
      iconName: contentDocument.content.categoryIcons[category.id],
      id: category.id,
      title: category.title,
      href: categoryHref(category.id),
      image: category.image,
      productCount: category.productCount,
   }))

   const shortcuts: ShortcutItem[] = buildHomeShortcuts(
      rootCategories,
      await getHomeShortcutSettings()
   ).map((item) => ({
      ...item,
      iconName: contentDocument.content.categoryIcons[item.id],
   }))

   const brandItems: BrandItem[] = brands.map((brand) => {
      const formatProductsBrandEncodeUricomponentBrandTitle = () => {
         const formatted =
            `/products?brand=${encodeURIComponent(brand.title)}` as const
         return formatted
      }
      return {
         id: brand.id,
         title: brand.title,
         logo: brand.logo ?? null,
         href: formatProductsBrandEncodeUricomponentBrandTitle(),
      }
   })

   const magArticles: MagArticle[] = posts.map((post) => {
      const formatBlogPostSlug = () => {
         const formatted = `/blog/${post.slug}` as const
         return formatted
      }
      return {
         slug: post.slug,
         title: post.title,
         image: post.image,
         description: post.description,
         publishedAt: (post.publishedAt ?? post.createdAt).toISOString(),
         href: formatBlogPostSlug(),
         authorName: post.author?.name ?? null,
         category: post.categories?.[0] ?? null,
         keywords: post.keywords ?? [],
         readingMinutes: Math.max(
            1,
            Math.ceil(
               (post.content ?? '').split(/\s+/).filter(Boolean).length / 200
            )
         ),
      }
   })

   const featuredProducts = products.map((product) =>
      toProductSummary(product, ratings.get(product.id))
   )
   const discountedProducts = discounted.map((product) =>
      toProductSummary(product, ratings.get(product.id))
   )

   const sectionSettings = new Map(
      contentDocument.content.homepage.sections.map((section) => [
         section.id,
         section,
      ])
   )
   const sectionHeading = (id: HomeSectionId, fallback: string) =>
      sectionSettings.get(id)?.heading || fallback
   const sectionDescription = (id: HomeSectionId, fallback: string) =>
      sectionSettings.get(id)?.description || fallback
   const sectionHref = (id: HomeSectionId, fallback: string) =>
      sectionSettings.get(id)?.href || fallback
   const sectionLinkLabel = (id: HomeSectionId, fallback: string) =>
      sectionSettings.get(id)?.linkLabel || fallback
   /* Admin section descriptions surface as section subtitles; an empty
      description stays absent rather than rendering an empty line. */
   const sectionSubtitle = (id: HomeSectionId, fallback = '') =>
      sectionDescription(id, fallback) || undefined

   const homeNodes = {
      hero: (
         <section key="hero" className="space-y-4 md:space-y-5">
            <HeroSlider
               banners={heroBanners}
               ariaLabel={sectionHeading(HERO, t('heroSliderLabel'))}
               previousLabel={t('prevSlide')}
               nextLabel={t('nextSlide')}
               headline={sectionHeading(HERO, t('heroTitle'))}
               badge={t('heroBadge')}
               defaultCtaLabel={sectionLinkLabel(HERO, t('browseShop'))}
            />
            {heroBanners.length === 0 ? (
               <div className="bg-hero-wash relative isolate overflow-hidden rounded-3xl border border-border px-6 py-14 shadow-lift md:px-12 md:py-20 lg:px-16">
                  <span
                     aria-hidden="true"
                     className="absolute -end-16 -top-16 h-56 w-56 rounded-full bg-digikala-soft opacity-70 blur-3xl"
                  />
                  <span
                     aria-hidden="true"
                     className="absolute -bottom-24 start-1/3 h-48 w-48 rounded-full bg-brand-soft blur-3xl"
                  />
                  <div className="relative max-w-2xl">
                     <span className="inline-flex items-center rounded-full bg-digikala-soft px-3.5 py-1.5 text-xs font-black text-brand-foreground">
                        {t('heroBadge')}
                     </span>
                     <h1 className="mt-5 text-3xl font-black leading-snug text-foreground md:text-5xl md:leading-tight">
                        {sectionHeading(HERO, t('heroTitle'))}
                     </h1>
                     <p className="mt-4 max-w-xl text-sm leading-8 text-muted-foreground md:text-base md:leading-8">
                        {sectionDescription(HERO, t('heroSubtitle'))}
                     </p>
                     <Link
                        href={sectionHref(HERO, PRODUCTS)}
                        className="mt-7 inline-flex min-h-12 items-center gap-2 rounded-full bg-digikala px-7 text-sm font-black text-digikala-foreground shadow-lift transition hover:bg-crimson"
                     >
                        {sectionLinkLabel(HERO, t('browseShop'))}
                        <ArrowLeftIcon className="h-4 w-4" aria-hidden="true" />
                     </Link>
                  </div>
               </div>
            ) : null}
            <TrustBenefits marks={contentDocument.content.trust} />
         </section>
      ),
      shortcuts: (
         <ShortcutIcons
            key="shortcuts"
            items={shortcuts}
            ariaLabel={sectionHeading(SHORTCUTS, t('shortcutsLabel'))}
            className="-mx-3 px-3 sm:-mx-5 sm:px-5 md:mx-0 md:px-0"
         />
      ),
      offers: (
         <AmazingOffersSection
            key="offers"
            offers={offers}
            title={sectionHeading(OFFERS, t('amazingTitle'))}
            subtitle={sectionSubtitle(OFFERS)}
            endsInLabel={t('amazingEndsIn')}
            seeAllHref={sectionHref(OFFERS, DISCOUNTED_PRODUCTS)}
            seeAllLabel={sectionLinkLabel(OFFERS, t('discountSelection'))}
            soldLabel={t('amazingSold')}
         />
      ),
      discounted: (
         <div
            key="discounted"
            id="discounted-products"
            className="scroll-mt-20"
         >
            <ProductCarouselSection
               title={sectionHeading(DISCOUNTED, t('discountedTitle'))}
               subtitle={sectionSubtitle(DISCOUNTED)}
               products={discountedProducts}
               actionLabel={sectionLinkLabel(DISCOUNTED, t('browseShop'))}
               actionHref={sectionHref(DISCOUNTED, PRODUCTS)}
            />
         </div>
      ),
      promos: (
         <PromoBannerGrid
            key="promos"
            banners={promoBanners}
            ariaLabel={sectionHeading(PROMOS, t('promoGridLabel'))}
         />
      ),
      categories: (
         <CategoryGrid
            key="categories"
            categories={categoryTiles}
            title={sectionHeading(CATEGORIES, t('categoriesTitle2'))}
            subtitle={sectionSubtitle(
               CATEGORIES,
               t('popularCategoriesDescription')
            )}
            className="rounded-3xl border border-border bg-card p-4 shadow-card md:p-6"
            actionLabel={sectionLinkLabel(CATEGORIES, t('discountedSeeAll'))}
            actionHref={sectionHref(CATEGORIES, PRODUCTS)}
            countLabel={t.raw(CATEGORY_COUNT) as string}
         />
      ),
      newArrivals: (
         <ProductCarouselSection
            key="newArrivals"
            title={sectionHeading(NEW_ARRIVALS, t('newArrivalsTitle'))}
            subtitle={sectionSubtitle(NEW_ARRIVALS, t('curatedDescription'))}
            products={featuredProducts}
            actionLabel={sectionLinkLabel(NEW_ARRIVALS, t('newArrivalsSeeAll'))}
            actionHref={sectionHref(NEW_ARRIVALS, PRODUCTS)}
         />
      ),
      brands: (
         <BrandStrip
            key="brands"
            brands={brandItems}
            title={sectionHeading(BRANDS, t('brandsTitle'))}
            subtitle={sectionSubtitle(BRANDS)}
            ariaLabel={sectionHeading(BRANDS, t('brandsLabel'))}
         />
      ),
      magazine: (
         <MagSection
            key="magazine"
            articles={magArticles}
            title={sectionHeading(MAGAZINE, t('magTitle'))}
            subtitle={sectionSubtitle(MAGAZINE)}
            seeAllLabel={sectionLinkLabel(MAGAZINE, t('magSeeAll'))}
            seeAllHref={sectionHref(MAGAZINE, BLOG)}
            ariaLabel={sectionHeading(MAGAZINE, t('magLabel'))}
         />
      ),
      seo: (
         <SeoTextBlock
            key="seo"
            content={{
               title: sectionHeading(
                  SEO_TITLE_SECTION_HEADING_S,
                  t('seoTitle')
               ),
               body: sectionDescription(
                  SEO_TITLE_SECTION_HEADING_S,
                  t('seoBody')
               ),
               href: sectionHref(SEO_TITLE_SECTION_HEADING_S, PRODUCTS),
            }}
            expandLabel={t('seoExpand')}
            collapseLabel={t('seoCollapse')}
         />
      ),
   } satisfies Record<HomeSectionId, ReactNode>
   const orderedHomeSections = contentDocument.content.homepage.sections
      .filter((section) => section.visible)
      .toSorted((a, b) => a.sortOrder - b.sortOrder)
      .map((section) => homeNodes[section.id])

   return (
      <div
         className="flex flex-col gap-9 pb-10 md:gap-12 md:pb-14 lg:gap-14"
         dir="rtl"
      >
         {/* Story ring first, Instagram-style, above the hero. Its own
             Suspense boundary: the skeleton shows while live stories
             load, and the section renders nothing when none are live. */}
         <Suspense fallback={<HomeStoriesSkeleton />}>
            <HomeStoriesSection />
         </Suspense>
         {orderedHomeSections}
      </div>
   )
}
