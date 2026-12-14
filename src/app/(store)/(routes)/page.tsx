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
import { selectHomeDiscounts } from '@/lib/home-discounts'
import { soldPercent } from '@/lib/price'
import prisma from '@/lib/prisma'
import { VARIANT_CARD_INCLUDE, toProductSummary } from '@/lib/product-mapper'
import { getRatingSummaries } from '@/lib/ratings'
import { getSoldCounts } from '@/lib/sales'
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

export const revalidate = 60

/* Deterministic icon cycle for category-derived shortcuts. */
const SHORTCUT_ICONS: ShortcutItem['icon'][] = [
   'phone',
   'laptop',
   'watch',
   'headphones',
   'cable',
   'bag',
   'gift',
   'shirt',
   'sparkles',
   'home',
]

export default async function Index() {
   const t = await getTranslations('home')

   const [products, discountCandidates, categories, banners, brands, posts] =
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
         prisma.category.findMany({
            where: {
               isActive: true,
               products: { some: { status: 'PUBLISHED', isAvailable: true } },
            },
            select: {
               id: true,
               title: true,
               image: true,
               _count: {
                  select: {
                     products: {
                        where: { status: 'PUBLISHED', isAvailable: true },
                     },
                  },
               },
            },
            orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }],
            take: 12,
         }),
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

   const categoryTiles: CategoryTile[] = categories.map((category) => ({
      id: category.id,
      title: category.title,
      href: `/products?category=${encodeURIComponent(category.title)}`,
      image: category.image,
      productCount: category._count.products,
   }))

   const shortcuts: ShortcutItem[] = categories
      .slice(0, 10)
      .map((category, index) => ({
         id: category.id,
         label: category.title,
         href: `/products?category=${encodeURIComponent(category.title)}`,
         icon: SHORTCUT_ICONS[index % SHORTCUT_ICONS.length],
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

   return (
      <div className="flex flex-col gap-5 pb-6 md:gap-8" dir="rtl">
         {heroBanners.length > 0 ? (
            <h1 className="sr-only">{t('heroTitle')}</h1>
         ) : null}
         <HeroSlider
            banners={heroBanners}
            ariaLabel={t('heroSliderLabel')}
            previousLabel={t('prevSlide')}
            nextLabel={t('nextSlide')}
         />

         {/* Fallback hero when the admin has not added any banner yet. */}
         {heroBanners.length === 0 ? (
            <section className="relative isolate overflow-hidden rounded-3xl border border-primary/10 bg-gradient-to-l from-secondary via-background to-muted px-6 py-12 text-center md:py-16">
               <h1 className="mx-auto max-w-2xl text-2xl font-black leading-relaxed text-foreground md:text-4xl">
                  {t('heroTitle')}
               </h1>
               <p className="mx-auto mt-3 max-w-xl text-sm leading-7 text-muted-foreground">
                  {t('heroSubtitle')}
               </p>
               <Link
                  href="/products"
                  className="mt-6 inline-flex h-12 items-center rounded-xl bg-digikala px-6 text-sm font-bold text-white transition hover:bg-crimson"
               >
                  {t('browseShop')}
               </Link>
            </section>
         ) : null}

         <ShortcutIcons items={shortcuts} ariaLabel={t('shortcutsLabel')} />

         <AmazingOffersSection
            offers={offers}
            title={t('amazingTitle')}
            endsInLabel={t('amazingEndsIn')}
            seeAllHref="#discounted-products"
            seeAllLabel={t('discountSelection')}
            soldLabel={t('amazingSold')}
         />

         <div id="discounted-products" className="scroll-mt-20">
            <ProductCarouselSection
               title={t('discountedTitle')}
               products={discountedProducts}
               actionLabel={t('browseShop')}
               actionHref="/products"
            />
         </div>
         <PromoBannerGrid
            banners={promoBanners}
            ariaLabel={t('promoGridLabel')}
         />

         <CategoryGrid
            categories={categoryTiles}
            title={t('categoriesTitle2')}
            actionLabel={t('discountedSeeAll')}
            actionHref="/products"
            countLabel={t.raw('categoryCount') as string}
         />

         <ProductCarouselSection
            title={t('newArrivalsTitle')}
            products={featuredProducts}
            actionLabel={t('newArrivalsSeeAll')}
            actionHref="/products"
         />

         <BrandStrip
            brands={brandItems}
            title={t('brandsTitle')}
            ariaLabel={t('brandsLabel')}
         />

         <MagSection
            articles={magArticles}
            title={t('magTitle')}
            seeAllLabel={t('magSeeAll')}
            seeAllHref="/blog"
            ariaLabel={t('magLabel')}
         />

         <SeoTextBlock
            content={{
               title: t('seoTitle'),
               body: t('seoBody'),
               href: '/products',
            }}
            expandLabel={t('seoExpand')}
            collapseLabel={t('seoCollapse')}
         />
      </div>
   )
}
