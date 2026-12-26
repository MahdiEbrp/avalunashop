import { AmazingOffersSection } from '@/components/home/amazing-offers-section'
import { BrandStrip } from '@/components/home/brand-strip'
import { CategoryGrid } from '@/components/home/category-grid'
import { ExpandableText } from '@/components/home/expandable-text'
import { HeroSlider } from '@/components/home/hero-slider'
import { MagSection } from '@/components/home/mag-section'
import { ProductCarouselSection } from '@/components/home/product-carousel-section'
import { PromoBannerGrid } from '@/components/home/promo-banner-grid'
import { SeoTextBlock } from '@/components/home/seo-text-block'
import { ShortcutIcons } from '@/components/home/shortcut-icons'
import { TrustBenefits } from '@/components/home/trust-benefits'
import { ProductCard } from '@/components/product/product-card'
import { Carousel } from '@/components/ui/carousel'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import type { ProductSummary } from '@/types/product'

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})

const emblaState = { selected: 1, scrollTo: vi.fn(), scrollNext: vi.fn(), scrollPrev: vi.fn() }
const emblaHandlers: Record<string, (() => void) | undefined> = {}
const emblaApi = {
   scrollTo: (index: number) => emblaState.scrollTo(index),
   scrollNext: () => emblaState.scrollNext(),
   scrollPrev: () => emblaState.scrollPrev(),
   canScrollPrev: () => true,
   canScrollNext: () => true,
   selectedScrollSnap: () => emblaState.selected,
   on: (event: string, handler: () => void) => {
      emblaHandlers[event] = handler
      handler()
   },
   off: vi.fn(),
}

vi.mock('embla-carousel-react', () => ({
   default: vi.fn(() => [vi.fn(), emblaApi]),
}))
vi.mock('embla-carousel-autoplay', () => ({
   default: vi.fn(() => ({ play: vi.fn(), stop: vi.fn() })),
}))

const product: ProductSummary = {
   id: 'p1',
   title: 'Shoe',
   description: 'Blue running shoe',
   brand: { id: 'b1', title: 'Acme', logo: '/logo.png' },
   categories: [{ id: 'c1', title: 'Shoes', description: null }],
   price: 100,
   discount: 25,
   isAvailable: true,
   isFastDelivery: true,
   stock: 3,
   images: ['/shoe.png'],
   rating: { average: 4.5, count: 8, distribution: [0, 0, 0, 2, 6] },
}

beforeEach(() => {
   emblaState.selected = 1
   emblaState.scrollTo.mockClear()
   emblaState.scrollNext.mockClear()
   emblaState.scrollPrev.mockClear()
   emblaApi.off.mockClear()
   for (const key of Object.keys(emblaHandlers)) {
      emblaHandlers[key] = undefined
   }
})

describe('home hero and promo rails', () => {
   it('renders no hero, no grid or no offers for empty collections', () => {
      const { container } = render(
         <>
            <HeroSlider banners={[]} ariaLabel="hero" previousLabel="prev" nextLabel="next" />
            <PromoBannerGrid banners={[]} ariaLabel="promo" />
            <AmazingOffersSection
               offers={[]}
               endsAt={new Date(Date.now() + 60_000).toISOString()}
               title="amazing"
               endsInLabel="ends"
               seeAllHref="/products?sale=1"
               seeAllLabel="all"
               soldLabel="sold"
            />
            <ShortcutIcons items={[]} ariaLabel="shortcuts" />
            <CategoryGrid categories={[]} title="cats" countLabel="{count}" />
            <ProductCarouselSection title="rail" products={[]} />
            <MagSection articles={[]} title="mag" ariaLabel="mag-label" />
         </>
      )

      expect(container).toBeEmptyDOMElement()
   })

   it('renders artwork, dots and arrow navigation for the hero slider', async () => {
      const user = userEvent.setup()
      render(
         <HeroSlider
            banners={[
               { id: 'b1', label: 'Banner one', image: '/one.png', href: '/one' },
               { id: 'b2', label: 'Banner two', image: '/two.png', href: '/two' },
            ]}
            ariaLabel="hero"
            previousLabel="previous banner"
            nextLabel="next banner"
         />
      )

      await user.click(screen.getByRole('button', { name: 'next banner' }))
      await user.click(screen.getByRole('button', { name: 'previous banner' }))
      await user.click(screen.getByRole('button', { name: '1 / 2' }))

      expect(emblaState.scrollNext).toHaveBeenCalled()
      expect(emblaState.scrollPrev).toHaveBeenCalled()
      expect(emblaState.scrollTo).toHaveBeenCalledWith(0)
   })

   it('hides the hero arrows and dots when only one banner exists', () => {
      render(
         <HeroSlider
            banners={[
               { id: 'b1', label: 'Only banner', image: '/one.png', href: '/one' },
            ]}
            ariaLabel="hero"
            previousLabel="previous banner"
            nextLabel="next banner"
         />
      )

      expect(screen.getByRole('region', { name: 'hero' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'next banner' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '1 / 1' })).not.toBeInTheDocument()
   })

   it('renders promo tiles, shortcut fallbacks and category counts', () => {
      render(
         <>
            <PromoBannerGrid
               banners={[
                  { id: 'p1', label: 'Promo one', image: '/promo.png', href: '/promo' },
               ]}
               ariaLabel="promo-grid"
            />
            <ShortcutIcons
               items={[
                  { id: 's1', label: 'Phone', href: '/products?q=phone', icon: 'phone' },
                  { id: 's2', label: 'Unknown', href: '/unknown', icon: 'strange' as never },
               ]}
               ariaLabel="shortcuts"
            />
            <CategoryGrid
               categories={[
                  { id: 'c1', title: 'Shoes', href: '/products?category=Shoes', productCount: 12 },
               ]}
               title="Categories"
               actionLabel="see all"
               actionHref="/products"
               countLabel="{count} item"
            />
         </>
      )

      expect(screen.getAllByRole('link', { name: /Promo one/ })[0]).toHaveAttribute('href', '/promo')
      expect(screen.getByRole('link', { name: /Unknown/ })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'see all' })).toHaveAttribute('href', '/products')
      expect(screen.getByText('۱۲ item')).toBeInTheDocument()
   })
})

const offer = (id: string, price: number, discount: number, image: string | null) => ({
   id,
   title: `Offer ${id}`,
   image,
   price,
   discount,
   isFastDelivery: false,
   stock: 10,
   soldCount: 3,
   soldPercent: 23,
})

describe('home merchandised shelves', () => {
   it('does not imply an expiry when no real campaign deadline exists', () => {
      render(<AmazingOffersSection offers={[offer('a', 100, 20, '/a.png')]} title="Offers" endsInLabel="Ends soon" seeAllHref="/products" seeAllLabel="See all" soldLabel="sold" />)
      expect(screen.queryByRole('timer')).not.toBeInTheDocument()
      expect(screen.queryByText('Ends soon')).not.toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Offer a/ })).toBeInTheDocument()
   })


   it('renders discounted prices, delivery promises and sold-through bars', () => {
      render(
         <AmazingOffersSection
            offers={[
               offer('a', 100, 20, '/a.png'),
               {
                  ...offer('b', 0, 0, null),
                  isFastDelivery: true,
                  soldPercent: 0,
               },
            ]}
            endsAt={new Date(Date.now() + 60_000).toISOString()}
            title="Amazing offers"
            endsInLabel="Ends soon"
            seeAllHref="/products?sale=1"
            seeAllLabel="See all"
            soldLabel="sold"
         />
      )

      expect(screen.getByRole('region', { name: 'Amazing offers' })).toBeInTheDocument()
      expect(screen.getAllByRole('timer', { name: 'Ends soon' })).toHaveLength(2)
      expect(screen.getByText('بدون تصویر')).toBeInTheDocument()
      expect(screen.getAllByRole('progressbar', { name: 'sold' })).toHaveLength(2)
      expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/products?sale=1')
   })

   it('renders brand logos and monogram fallbacks', () => {
      render(
         <BrandStrip
            brands={[
               { id: 'b1', title: 'Acme', logo: '/brand.png', href: '/products?brand=Acme' },
               { id: 'b2', title: 'Bazaar', logo: null, href: '/products?brand=Bazaar' },
            ]}
            title="Brands"
            ariaLabel="Popular brands"
         />
      )

      expect(screen.getByRole('link', { name: /Acme/ })).toHaveAttribute('href', '/products?brand=Acme')
      expect(screen.getByText('B')).toBeInTheDocument()
   })

   it('renders magazine cards including the featured first article', () => {
      render(
         <MagSection
            articles={[
               { slug: 'one', title: 'Article one', image: '/one.png', description: 'Lead', publishedAt: '2026-01-01', href: '/blog/one' },
               { slug: 'two', title: 'Article two', image: '/two.png', description: 'Other', publishedAt: '2026-01-02', href: '/blog/two' },
            ]}
            title="Magazine"
            seeAllLabel="See all"
            seeAllHref="/blog"
            ariaLabel="Magazine rail"
         />
      )

      expect(screen.getByRole('link', { name: /Article one/ })).toHaveAttribute('href', '/blog/one')
      expect(screen.getByText('Lead')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/blog')
   })

   it('renders the SEO block and expands the collapsed copy', async () => {
      const user = userEvent.setup()
      const { container } = render(
         <SeoTextBlock
            content={{ title: 'About accessories', body: 'Line one\nLine two', href: '/about' }}
            expandLabel="Expand"
            collapseLabel="Collapse"
         />
      )

      expect(container.querySelector('p')).toHaveClass('line-clamp-2')
      await user.click(screen.getByRole('button', { name: 'Expand' }))
      expect(screen.getByRole('button', { name: 'Collapse' })).toHaveAttribute('aria-expanded', 'true')
   })

   it('shows product rails and disappears when the shelf is empty', () => {
      const { rerender } = render(
         <ProductCarouselSection
            title="New arrivals"
            subtitle="Fresh this week"
            products={[product]}
            actionLabel="See all"
            actionHref="/products?sort=new"
            ariaLabel="New arrivals rail"
         />
      )

      expect(screen.getByText('Fresh this week')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'See all' })).toHaveAttribute('href', '/products?sort=new')

      rerender(<ProductCarouselSection title="Empty" products={[]} />)
      expect(screen.queryByText('Empty')).not.toBeInTheDocument()
   })
})

describe('shared product cards and carousel', () => {
   it('renders full and fallback card states', () => {
      const { rerender } = render(<ProductCard product={product} eager />)
      expect(screen.getAllByRole('link', { name: 'Shoe' }).length).toBeGreaterThan(0)
      expect(screen.getByText('فقط ۳ عدد باقی مانده')).toBeInTheDocument()

      rerender(
         <ProductCard
            product={{
               ...product,
               id: 'p2',
               images: [],
               discount: 0,
               rating: undefined,
               isAvailable: false,
               stock: 0,
               brand: null,
               isFastDelivery: false,
            }}
         />
      )
      expect(screen.getByText('بدون تصویر')).toBeInTheDocument()
      expect(screen.getByText('ناموجود')).toBeInTheDocument()
   })

   it('wraps a single child and wires the carousel buttons when scroll is possible', async () => {
      const user = userEvent.setup()
      render(
         <Carousel ariaLabel="rail" previousLabel="قبلی" nextLabel="بعدی">
            <p>slide</p>
         </Carousel>
      )

      await user.click(screen.getByRole('button', { name: 'قبلی' }))
      await user.click(screen.getByRole('button', { name: 'بعدی' }))
      expect(emblaState.scrollPrev).toHaveBeenCalled()
      expect(emblaState.scrollNext).toHaveBeenCalled()
   })
})

describe('landing trust strip and section subtitles', () => {
   it('links each standing promise to the policy page that backs it', () => {
      render(<TrustBenefits />)

      expect(
         screen.getByRole('region', { name: 'مزیت‌های خرید از آوالونا شاپ' })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: /ضمانت اصالت کالا/ })
      ).toHaveAttribute('href', '/terms')
      expect(
         screen.getByRole('link', { name: /۷ روز مهلت تست و مرجوعی/ })
      ).toHaveAttribute('href', '/returns')
      expect(
         screen.getByRole('link', { name: /ارسال سریع به سراسر کشور/ })
      ).toHaveAttribute('href', '/shipping')
      expect(
         screen.getByRole('link', { name: /پرداخت امن و مطمئن/ })
      ).toHaveAttribute('href', '/faq')
   })

   it('renders admin trust marks, external ones in a new tab', () => {
      render(
         <TrustBenefits
            marks={[
               {
                  id: 'enamad',
                  label: 'نماد اعتماد',
                  href: 'https://example.com/enamad',
                  image: '/enamad.png',
               },
               {
                  id: 'internal',
                  label: 'درباره ما',
                  href: '/about',
                  image: '/about.png',
               },
            ]}
         />
      )

      const external = screen.getByRole('link', { name: /نماد اعتماد/ })
      expect(external).toHaveAttribute('target', '_blank')
      expect(external).toHaveAttribute('rel', 'noopener noreferrer')
      expect(
         screen.getByRole('link', { name: /درباره ما/ })
      ).not.toHaveAttribute('target')
   })

   it('shows admin subtitles on category, brand and magazine sections', () => {
      render(
         <>
            <CategoryGrid
               categories={[
                  {
                     id: 'c1',
                     title: 'Shoes',
                     href: '/products',
                     productCount: 2,
                  },
               ]}
               title="Categories"
               subtitle="Pick a shelf"
               countLabel="{count} item"
            />
            <BrandStrip
               brands={[
                  { id: 'b1', title: 'Acme', logo: null, href: '/products' },
               ]}
               title="Brands"
               subtitle="Labels we carry"
               ariaLabel="Brands rail"
            />
            <MagSection
               articles={[
                  {
                     slug: 'one',
                     title: 'Article one',
                     image: null,
                     description: 'Lead',
                     publishedAt: '2026-01-01',
                     href: '/blog/one',
                  },
               ]}
               title="Magazine"
               subtitle="Style notes"
               ariaLabel="Magazine rail"
            />
         </>
      )

      expect(screen.getByText('Pick a shelf')).toBeInTheDocument()
      expect(screen.getByText('Labels we carry')).toBeInTheDocument()
      expect(screen.getByText('Style notes')).toBeInTheDocument()
   })

   it('shows the offers subtitle only when no countdown line replaces it', () => {
      const { rerender } = render(
         <AmazingOffersSection
            offers={[offer('a', 100, 20, '/a.png')]}
            title="Offers"
            subtitle="Hand-picked discounts"
            endsInLabel="Ends soon"
            seeAllHref="/products"
            seeAllLabel="See all"
            soldLabel="sold"
         />
      )
      expect(screen.getByText('Hand-picked discounts')).toBeInTheDocument()

      rerender(
         <AmazingOffersSection
            offers={[offer('a', 100, 20, '/a.png')]}
            endsAt={new Date(Date.now() + 60_000).toISOString()}
            title="Offers"
            subtitle="Hand-picked discounts"
            endsInLabel="Ends soon"
            seeAllHref="/products"
            seeAllLabel="See all"
            soldLabel="sold"
         />
      )
      expect(
         screen.queryByText('Hand-picked discounts')
      ).not.toBeInTheDocument()
      expect(screen.getAllByText('Ends soon').length).toBeGreaterThan(0)
   })
})

describe('expandable text primitive', () => {
   it('toggles between the clamped and expanded labels', async () => {
      const user = userEvent.setup()
      render(<ExpandableText text="Long copy" expandLabel="more" collapseLabel="less" />)

      await user.click(screen.getByRole('button', { name: 'more' }))
      expect(screen.getByRole('button', { name: 'less' })).toHaveAttribute('aria-expanded', 'true')
   })
})

describe('landing polish after desktop QA', () => {
   it('composes badge, visible H1, slide label and default CTA, dots at the bottom', () => {
      render(
         <HeroSlider
            banners={[
               {
                  id: 'b1',
                  label: 'Banner one',
                  image: '/one.png',
                  href: '/one',
               },
               {
                  id: 'b2',
                  label: 'Banner two',
                  image: '/two.png',
                  href: '/two',
               },
            ]}
            ariaLabel="hero"
            previousLabel="previous banner"
            nextLabel="next banner"
            headline="Headline here"
            badge="Badge"
            defaultCtaLabel="Shop now"
         />
      )

      expect(
         screen.getByRole('heading', { level: 1, name: 'Headline here' })
      ).toBeInTheDocument()
      expect(screen.getByText('Badge')).toBeInTheDocument()
      /* selected snap is 1 in the embla double */
      expect(screen.getByText('Banner two')).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'Shop now: Banner two' })
      ).toHaveAttribute('href', '/two')
      const dots = screen.getByRole('button', { name: '1 / 2' }).parentElement
      expect(dots?.className).toContain('bottom-4')
      expect(dots?.className).toContain('end-5')
      expect(dots?.className).not.toContain('top-4')
   })

   it('centres trust cells and few-item shortcut, category and magazine groups', () => {
      const { container } = render(
         <>
            <TrustBenefits />
            <ShortcutIcons
               items={[{ id: 's1', label: 'Only', href: '/only', icon: 'bag' }]}
               ariaLabel="shortcuts"
            />
            <CategoryGrid
               categories={[
                  {
                     id: 'c1',
                     title: 'Shoes',
                     href: '/products',
                     productCount: 5,
                  },
               ]}
               title="Categories"
               countLabel="{count} item"
            />
            <MagSection
               articles={[
                  {
                     slug: 'one',
                     title: 'Solo article',
                     image: '/one.png',
                     description: 'Lead',
                     publishedAt: '2026-01-01',
                     href: '/blog/one',
                  },
               ]}
               title="Magazine"
               ariaLabel="Magazine rail"
            />
         </>
      )

      const trustLink = screen.getByRole('link', { name: /ضمانت اصالت کالا/ })
      expect(trustLink.className).toContain('justify-center')
      expect(
         screen.getByRole('navigation', { name: 'shortcuts' }).className
      ).toContain('justify-center')
      const category = screen.getByRole('link', { name: /Shoes/ })
      expect(category.parentElement?.className).toContain('justify-center')
      expect(category.parentElement?.className).toContain('max-w-4xl')
      const article = screen.getByText('Solo article').closest('article')
      expect(article?.className).toContain('sm:flex-row')
      expect(article?.parentElement?.className).toContain('max-w-4xl')
      expect(container).toBeTruthy()
   })

   it('fades the clipped carousel edge as a scroll cue', () => {
      const { container } = render(
         <Carousel ariaLabel="rail" edgeFade>
            <p>one</p>
            <p>two</p>
         </Carousel>
      )

      expect(
         container.querySelector('[data-carousel-fade="next"]')
      ).not.toBeNull()
      expect(
         container.querySelector('[data-carousel-fade="previous"]')
      ).not.toBeNull()
   })
})
