import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { AmazingOffersSection } from '@/components/home/amazing-offers-section'
import { BrandStrip } from '@/components/home/brand-strip'
import { CategoryGrid } from '@/components/home/category-grid'
import { HeroSlider } from '@/components/home/hero-slider'
import { MagSection } from '@/components/home/mag-section'
import { ProductCarouselSection } from '@/components/home/product-carousel-section'
import { PromoBannerGrid } from '@/components/home/promo-banner-grid'
import { SeoTextBlock } from '@/components/home/seo-text-block'
import { ShortcutIcons } from '@/components/home/shortcut-icons'
import { buildAmazingOffers } from '@/lib/amazing-offers'
import { bannerHref } from '@/lib/banner-link'
import type { HomeSectionId } from '@/lib/content-schema'
import { selectHomeDiscounts } from '@/lib/home-discounts'
import { getHomeShortcutSettings } from '@/lib/home-shortcut-settings'
import { buildHomeShortcuts } from '@/lib/home-shortcuts'
import { soldPercent } from '@/lib/price'
import prisma from '@/lib/prisma'
import { VARIANT_CARD_INCLUDE, toProductSummary } from '@/lib/product-mapper'
import { getRatingSummaries } from '@/lib/ratings'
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
import { getTranslations } from 'next-intl/server'
import Link from 'next/link'
import type { ReactNode } from 'react'

export const revalidate = 60

export default async function Index() {
   const t = await getTranslations(MESSAGE_NAMESPACE.home)

   const [products, discountCandidates, categoryIndex, banners, brands, posts] =
      await Promise.all([
         prisma.product.findMany({
            where: { status: 'PUBLISHED', isAvailable: true },
            include: { brand: true, categories: true, ...VARIANT_CARD_INCLUDE },
            orderBy: { createdAt: 'desc' },
            take: 10,
         }),
         prisma.product.findMany({
            where: {
               status: 'PUBLISHED',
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
            orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
            take: 48,
         }),
         getStorefrontCategories(),
         prisma.banner.findMany({
            where: { isActive: true },
            select: {
               id: true,
               label: true,
               image: true,
               linkUrl: true,
               mobileImage: true,
               categories: { select: { title: true } },
            },
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
            take: 7,
         }),
         prisma.brand.findMany({
            where: {
               products: { some: { status: 'PUBLISHED', isAvailable: true } },
            },
            select: { id: true, title: true, logo: true },
            orderBy: { title: 'asc' },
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
            orderBy: { createdAt: 'desc' },
            take: 4,
            select: {
               slug: true,
               title: true,
               image: true,
               description: true,
               createdAt: true,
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

   const heroBanners: HeroBanner[] = banners.slice(0, 3).map((banner) => ({
      id: banner.id,
      label: banner.label,
      image: banner.image,
      mobileImage: banner.mobileImage,
      href: bannerHref(banner.linkUrl, banner.categories[0]?.title),
   }))

   const promoBanners: PromoBanner[] = banners.slice(3, 7).map((banner) => ({
      id: banner.id,
      label: banner.label,
      image: banner.image,
      mobileImage: banner.mobileImage,
      href: bannerHref(banner.linkUrl, banner.categories[0]?.title),
   }))

   // Homepage discovery shows roots, not a flat mix of every category level.
   // Counts/artwork come from the same request-scoped read as the header.
   const rootCategories = storefrontCategoryTree(categoryIndex)
   const categories = rootCategories.slice(0, 12)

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

   const brandItems: BrandItem[] = brands.map((brand) => ({
      id: brand.id,
      title: brand.title,
      logo: brand.logo ?? null,
      href: `/products?brand=${encodeURIComponent(brand.title)}`,
   }))

   const magArticles: MagArticle[] = posts.map((post) => ({
      slug: post.slug,
      title: post.title,
      image: post.image,
      description: post.description,
      publishedAt: post.createdAt.toISOString(),
      href: `/blog/${post.slug}`,
   }))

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

   const homeNodes = {
      hero: (
         <section key="hero" className="space-y-4">
            {heroBanners.length > 0 ? (
               <h1 className="sr-only">
                  {sectionHeading('hero', t('heroTitle'))}
               </h1>
            ) : null}
            <HeroSlider
               banners={heroBanners}
               ariaLabel={sectionHeading('hero', t('heroSliderLabel'))}
               previousLabel={t('prevSlide')}
               nextLabel={t('nextSlide')}
            />
            {heroBanners.length === 0 ? (
               <div className="relative isolate overflow-hidden rounded-3xl border border-primary/10 bg-gradient-to-l from-secondary via-background to-muted px-6 py-12 text-center md:py-16">
                  <h1 className="mx-auto max-w-2xl text-2xl font-black leading-relaxed text-foreground md:text-4xl">
                     {sectionHeading('hero', t('heroTitle'))}
                  </h1>
                  <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-muted-foreground">
                     {sectionDescription('hero', t('heroSubtitle'))}
                  </p>
                  <Link
                     href={sectionHref('hero', '/products')}
                     className="mt-6 inline-flex h-12 items-center rounded-xl bg-digikala px-6 text-sm font-bold text-white transition hover:bg-crimson"
                  >
                     {sectionLinkLabel('hero', t('browseShop'))}
                  </Link>
               </div>
            ) : null}
         </section>
      ),
      shortcuts: (
         <ShortcutIcons
            key="shortcuts"
            items={shortcuts}
            ariaLabel={sectionHeading('shortcuts', t('shortcutsLabel'))}
         />
      ),
      offers: (
         <AmazingOffersSection
            key="offers"
            offers={offers}
            title={sectionHeading('offers', t('amazingTitle'))}
            endsInLabel={t('amazingEndsIn')}
            seeAllHref={sectionHref('offers', '#discounted-products')}
            seeAllLabel={sectionLinkLabel('offers', t('discountSelection'))}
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
               title={sectionHeading('discounted', t('discountedTitle'))}
               products={discountedProducts}
               actionLabel={sectionLinkLabel('discounted', t('browseShop'))}
               actionHref={sectionHref('discounted', '/products')}
            />
         </div>
      ),
      promos: (
         <PromoBannerGrid
            key="promos"
            banners={promoBanners}
            ariaLabel={sectionHeading('promos', t('promoGridLabel'))}
         />
      ),
      categories: (
         <CategoryGrid
            key="categories"
            categories={categoryTiles}
            title={sectionHeading('categories', t('categoriesTitle2'))}
            actionLabel={sectionLinkLabel('categories', t('discountedSeeAll'))}
            actionHref={sectionHref('categories', '/products')}
            countLabel={t.raw('categoryCount') as string}
         />
      ),
      newArrivals: (
         <ProductCarouselSection
            key="newArrivals"
            title={sectionHeading('newArrivals', t('newArrivalsTitle'))}
            products={featuredProducts}
            actionLabel={sectionLinkLabel(
               'newArrivals',
               t('newArrivalsSeeAll')
            )}
            actionHref={sectionHref('newArrivals', '/products')}
         />
      ),
      brands: (
         <BrandStrip
            key="brands"
            brands={brandItems}
            title={sectionHeading('brands', t('brandsTitle'))}
            ariaLabel={sectionHeading('brands', t('brandsLabel'))}
         />
      ),
      magazine: (
         <MagSection
            key="magazine"
            articles={magArticles}
            title={sectionHeading('magazine', t('magTitle'))}
            seeAllLabel={sectionLinkLabel('magazine', t('magSeeAll'))}
            seeAllHref={sectionHref('magazine', '/blog')}
            ariaLabel={sectionHeading('magazine', t('magLabel'))}
         />
      ),
      seo: (
         <SeoTextBlock
            key="seo"
            content={{
               title: sectionHeading('seo', t('seoTitle')),
               body: sectionDescription('seo', t('seoBody')),
               href: sectionHref('seo', '/products'),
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
      <div className="flex flex-col gap-5 pb-6 md:gap-8" dir="rtl">
         {orderedHomeSections}
      </div>
   )
}
