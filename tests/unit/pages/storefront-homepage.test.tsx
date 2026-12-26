import HomePage from '@/app/(store)/(routes)/page'
import { render, screen, within } from '@testing-library/react'

import { prismaMock } from '../support/db'

vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

beforeEach(() => {
   prismaMock.$queryRaw.mockResolvedValue([])
})

describe('storefront homepage discovery', () => {
   it('loads published available arrivals, relevant categories and active ordered banners', async () => {
      prismaMock.product.findMany.mockResolvedValue([
         {
            id: 'p1',
            title: 'Shoe',
            description: 'Blue',
            price: 10,
            discount: 0,
            stock: 5,
            isFastDelivery: false,
            isAvailable: true,
            isFeatured: true,
            images: ['/a.png'],
            createdAt: new Date('2024-05-01'),
            categories: [{ id: 'category-1', title: 'زیورآلات' }],
            brand: { id: 'br1', title: 'Acme', logo: null },
         },
      ])
      prismaMock.$queryRaw.mockResolvedValue([
         {
            id: 'category-1',
            title: 'زیورآلات',
            image: '/jewelry.png',
            parentId: null,
            sortOrder: 0,
            productCount: 3,
         },
      ])
      prismaMock.banner.findMany.mockResolvedValue([
         {
            id: 'b1',
            image: '/banner-1.png',
            label: 'فروش ویژه',
            linkUrl: '/products?brand=Acme',
            mobileImage: '/mobile-banner.png',
            placement: 'HERO',
            categories: [{ title: 'کیف' }],
         },
         {
            id: 'b2',
            image: '/banner-2.png',
            label: 'تخفیف فصلی',
            linkUrl: 'javascript:alert(1)',
            placement: 'HERO',
            categories: [],
         },
      ])
      prismaMock.blog.findMany.mockResolvedValue([
         {
            slug: 'راهنمای-خرید',
            title: 'راهنمای خرید زیورآلات',
            image: '/mag-1.png',
            description: 'چطور اکسسوری مناسب انتخاب کنیم',
            createdAt: new Date('2024-05-10T00:00:00.000Z'),
         },
      ])
      prismaMock.brand.findMany.mockResolvedValue([
         { id: 'br1', title: 'Acme', logo: '/acme.png' },
         { id: 'br2', title: 'Monobarand', logo: null },
      ])
      prismaMock.productReview.groupBy.mockResolvedValue([])
      prismaMock.orderItem.groupBy.mockResolvedValue([])

      render(await HomePage())

      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)

      /* Brands render with logos or monogram fallbacks, blog posts render in the mag rail. */
      const acmeLinks = screen.getAllByRole('link', { name: /Acme/ })
      expect(acmeLinks.length).toBeGreaterThan(0)
      /* The strip and the product card both deep-link into the brand filter. */
      for (const link of acmeLinks) {
         expect(link).toHaveAttribute('href', '/products?brand=Acme')
      }
      expect(screen.getByText('راهنمای خرید زیورآلات')).toBeInTheDocument()

      // Hero and promo tiles share the configured safe destination/fallback.
      for (const link of screen.getAllByRole('link', { name: 'فروش ویژه' })) {
         expect(link).toHaveAttribute('href', '/products?brand=Acme')
         expect(link.querySelector('source')).toHaveAttribute(
            'media',
            '(max-width: 639px)'
         )
         expect(link.querySelector('source')?.getAttribute('srcset')).toContain(
            'mobile-banner.png'
         )
      }
      for (const link of screen.getAllByRole('link', { name: 'تخفیف فصلی' })) {
         expect(link).toHaveAttribute('href', '/products')
      }
      const categoryRegion = screen.getByRole('region', {
         name: 'خرید بر اساس دسته‌بندی',
      })
      expect(
         categoryRegion.querySelector('img')?.getAttribute('src')
      ).toContain('jewelry.png')
      expect(
         screen.queryByRole('heading', { name: 'دسته‌بندی‌های پربازدید' })
      ).not.toBeInTheDocument()
      /* Both banners render inside the hero slider region. */
      expect(
         screen.getByRole('region', { name: 'بنرهای ویژه' })
      ).toBeInTheDocument()
      /* The category shortcut rail links to the filtered catalogue. */
      expect(
         screen
            .getAllByRole('link', { name: /زیورآلات/ })
            .some(
               (link) =>
                  link.getAttribute('href') === '/products?category=category-1'
            )
      ).toBe(true)
      /* Products are read in two rails: featured (take 10) and discounted
         (bounded pool of 48 before resolved selection). */
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({ isAvailable: true }),
            take: 10,
         })
      )
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               OR: expect.arrayContaining([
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
               ]),
            }),
            take: 48,
         })
      )
      expect(prismaMock.banner.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({
               isActive: true,
               placement: { in: ['HERO', 'PROMO'] },
            }),
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
            take: 12,
         })
      )
      expect(prismaMock.product.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ orderBy: { createdAt: 'desc' }, take: 10 })
      )
      expect(prismaMock.$queryRaw).toHaveBeenCalled()
      expect(prismaMock.category.findMany).not.toHaveBeenCalled()
      expect(prismaMock.blog.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ take: 4 })
      )
   })

   it('keeps the homepage useful when no products or category shortcuts exist', async () => {
      prismaMock.product.findMany.mockResolvedValue([])
      prismaMock.$queryRaw.mockResolvedValue([])
      prismaMock.banner.findMany.mockResolvedValue([])
      prismaMock.blog.findMany.mockResolvedValue([])

      render(await HomePage())

      expect(
         screen.getByRole('heading', { name: 'جزئیات کوچک، زیبایی ماندگار' })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'مشاهده فروشگاه' })
      ).toHaveAttribute('href', '/products')
      expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
   })

   it('orders amazing offers by discount percent and tolerates zero-price rows', async () => {
      const featured = {
         id: 'p1',
         title: 'Featured Shoe',
         description: 'Blue',
         price: 10,
         discount: 0,
         stock: 5,
         isFastDelivery: false,
         isAvailable: true,
         isFeatured: true,
         images: ['/a.png'],
         createdAt: new Date('2024-05-01'),
         categories: [{ id: 'category-1', title: 'زیورآلات' }],
         brand: { id: 'br1', title: 'Acme', logo: null },
      }
      const discounted = (
         id: string,
         title: string,
         price: number,
         discount: number,
         images: string[]
      ) => ({
         ...featured,
         id,
         title,
         price,
         discount,
         images,
         isFeatured: false,
         createdAt: new Date('2024-05-02'),
      })

      prismaMock.product.findMany
         .mockResolvedValueOnce([featured])
         .mockResolvedValueOnce([
            discounted('d-low', 'Low Deal', 100, 10, ['/lo.png']),
            discounted('d-free', 'Free Deal', 0, 5, []),
            discounted('d-high', 'High Deal', 100, 50, ['/hi.png']),
         ])
      prismaMock.$queryRaw.mockResolvedValue([])
      prismaMock.banner.findMany.mockResolvedValue([])
      prismaMock.blog.findMany.mockResolvedValue([])
      prismaMock.productReview.groupBy.mockResolvedValue([])
      prismaMock.orderItem.groupBy.mockResolvedValue([])

      render(await HomePage())

      const region = screen.getByRole('region', { name: 'پیشنهاد شگفت‌انگیز' })
      expect(within(region).queryByRole('timer')).not.toBeInTheDocument()
      expect(
         within(region).queryByText('زمان باقی‌مانده')
      ).not.toBeInTheDocument()
      expect(
         within(region).getByRole('link', { name: /High Deal/ })
      ).toHaveAttribute('href', '/product/d-high/high-deal')
      expect(
         within(region).getByRole('link', { name: /Low Deal/ })
      ).toBeInTheDocument()
   })

   it('omits a zero-price row instead of advertising a discount on a free item', async () => {
      /* `price: 0, discount: 5` cannot describe a real product: a discount is
         clamped to the price, so it resolves to 0 and the tile would read
         "free, was 5 تومان off" — a discount on nothing. The old code rendered
         the raw columns and showed exactly that. It is now dropped, because a
         campaign strip should not invent a saving. */
      const zeroPrice = {
         id: 'd-free',
         title: 'Free Deal',
         description: null,
         price: 0,
         discount: 5,
         stock: 5,
         isFastDelivery: false,
         isAvailable: true,
         isFeatured: false,
         images: [],
         createdAt: new Date('2024-05-02'),
         categories: [],
         brand: null,
      }

      prismaMock.product.findMany
         .mockResolvedValueOnce([])
         .mockResolvedValueOnce([zeroPrice])
      prismaMock.$queryRaw.mockResolvedValue([])
      prismaMock.banner.findMany.mockResolvedValue([])
      prismaMock.blog.findMany.mockResolvedValue([])
      prismaMock.productReview.groupBy.mockResolvedValue([])
      prismaMock.orderItem.groupBy.mockResolvedValue([])

      render(await HomePage())

      /* With nothing worth promoting the section is not rendered at all,
         rather than standing empty. */
      expect(
         screen.queryByRole('region', { name: 'پیشنهاد شگفت‌انگیز' })
      ).not.toBeInTheDocument()
   })
})

it('discovers variant-only discounts and excludes overrides without a resolved discount and zero stock', async () => {
   const base = {
      description: '',
      price: 100,
      discount: 0,
      stock: 5,
      isFastDelivery: false,
      isAvailable: true,
      images: [],
      categories: [],
      brand: null,
   }
   prismaMock.product.findMany.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
         ...base,
         id: 'variant',
         title: 'Variant Deal',
         variants: [{ price: 200, discount: 50, stock: 4, isAvailable: true }],
      },
      {
         ...base,
         id: 'override',
         title: 'No Deal',
         discount: 50,
         variants: [{ price: 100, discount: 0, stock: 4, isAvailable: true }],
      },
      { ...base, id: 'empty', title: 'Empty Deal', discount: 20, stock: 0 },
   ])
   prismaMock.banner.findMany.mockResolvedValue([])
   prismaMock.$queryRaw.mockResolvedValue([])
   prismaMock.brand.findMany.mockResolvedValue([])
   prismaMock.blog.findMany.mockResolvedValue([])
   prismaMock.productReview.groupBy.mockResolvedValue([])
   prismaMock.orderItem.groupBy.mockResolvedValue([])
   render(await HomePage())
   const rail = screen.getByRole('region', { name: 'حراج و تخفیف‌ها' })
   expect(within(rail).getByText('Variant Deal')).toBeInTheDocument()
   expect(screen.queryByText('No Deal')).not.toBeInTheDocument()
   expect(screen.queryByText('Empty Deal')).not.toBeInTheDocument()
   expect(prismaMock.orderItem.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({
         where: expect.objectContaining({ productId: { in: ['variant'] } }),
      })
   )
   expect(screen.getByRole('link', { name: 'گزیده تخفیف‌ها' })).toHaveAttribute(
      'href',
      '#discounted-products'
   )
})

it('allocates banners by explicit placement: hero slides and promo tiles', async () => {
   prismaMock.product.findMany.mockResolvedValue([])
   prismaMock.$queryRaw.mockResolvedValue([])
   prismaMock.brand.findMany.mockResolvedValue([])
   prismaMock.blog.findMany.mockResolvedValue([])
   prismaMock.productReview.groupBy.mockResolvedValue([])
   prismaMock.orderItem.groupBy.mockResolvedValue([])
   prismaMock.banner.findMany.mockResolvedValue(
      Array.from({ length: 7 }, (_, i) => ({
         id: `banner-${i}`,
         label: `Campaign ${i}`,
         image: `/banner-${i}.png`,
         placement: i < 3 ? 'HERO' : 'PROMO',
         categories: [],
      }))
   )
   render(await HomePage())
   const hero = screen.getByRole('region', { name: 'بنرهای ویژه' })
   for (let i = 0; i < 7; i += 1) {
      const links = screen.getAllByRole('link', { name: `Campaign ${i}` })
      expect(links).toHaveLength(1)
      expect(hero.contains(links[0])).toBe(i < 3)
   }
})

it('uses root discovery and subtree counts even when products belong only to descendants', async () => {
   prismaMock.$queryRaw.mockResolvedValue([
      {
         id: 'electronics',
         title: 'الکترونیک',
         image: '/categories/electronics.webp',
         parentId: null,
         sortOrder: 0,
         productCount: 2,
      },
      {
         id: 'mobile',
         title: 'موبایل',
         image: null,
         parentId: 'electronics',
         sortOrder: 0,
         productCount: 2,
      },
      {
         id: 'samsung',
         title: 'سامسونگ',
         image: null,
         parentId: 'mobile',
         sortOrder: 0,
         productCount: 2,
      },
   ])
   render(await HomePage())
   const grid = screen.getByRole('region', { name: 'خرید بر اساس دسته‌بندی' })
   const root = within(grid).getByRole('link', { name: /الکترونیک/ })
   expect(root).toHaveAttribute('href', '/products?category=electronics')
   expect(root.querySelector('img')?.getAttribute('src')).toContain(
      'electronics.webp'
   )
   expect(within(root).getByText('۲ محصول')).toBeInTheDocument()
   expect(
      within(grid).queryByRole('link', { name: /موبایل|سامسونگ/ })
   ).not.toBeInTheDocument()
})

it('applies persisted shortcut visibility/order/icons without hiding or replacing category-grid artwork', async () => {
   prismaMock.$queryRaw.mockResolvedValue([
      {
         id: 'a',
         title: 'زیورآلات',
         image: '/jewelry.png',
         parentId: null,
         sortOrder: 0,
         productCount: 2,
      },
      {
         id: 'b',
         title: 'کیف',
         image: '/bag.png',
         parentId: null,
         sortOrder: 1,
         productCount: 1,
      },
   ])
   prismaMock.appSetting.findUnique.mockResolvedValue({
      kind: 'Setting',
      isActive: true,
      value: JSON.stringify([
         { categoryId: 'a', icon: null, visible: false, sortOrder: 0 },
         { categoryId: 'b', icon: 'gift', visible: true, sortOrder: 0 },
      ]),
   })
   const { container } = render(await HomePage())
   const shortcuts = screen.getByRole('navigation', { name: 'میانبرها' })
   expect(
      within(shortcuts).queryByRole('link', { name: 'زیورآلات' })
   ).not.toBeInTheDocument()
   expect(within(shortcuts).getByRole('link', { name: 'کیف' })).toHaveAttribute(
      'href',
      '/products?category=b'
   )
   expect(shortcuts.querySelector('.lucide-gift')).not.toBeInTheDocument()
   expect(shortcuts.querySelector('img[src*="bag"]')).toBeInTheDocument()
   expect(container.querySelector('img[src*="jewelry"]')).toBeInTheDocument()
   expect(container.querySelector('img[src*="bag"]')).toBeInTheDocument()
})
