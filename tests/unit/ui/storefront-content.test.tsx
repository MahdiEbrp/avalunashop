import { ContactDetails } from '@/components/content/contact-details'
import { ContentIcon } from '@/components/content/content-icon'
import { ContentMenu } from '@/components/content/content-menu'
import { ContentPreview } from '@/components/content/content-preview'
import { ContentProvider } from '@/components/content/content-provider'
import { IconPicker } from '@/components/content/icon-picker'
import { LinkPicker } from '@/components/content/link-picker'
import { CategoryArtwork } from '@/components/home/category-artwork'
import Footer from '@/components/layout/footer'
import { FooterLinkGroups } from '@/components/layout/footer-link-groups'
import { PromoTopBanner } from '@/components/layout/promo-top-banner'
import { defaultContent } from '@/lib/content-schema'
import type { ContentDocument } from '@/lib/content-schema'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { act } from 'react'

vi.mock('next/navigation', () => import('../support/navigation'))

vi.mock('@/components/layout/newsletter-form', () => ({
   NewsletterForm: () => <div aria-label="خبرنامه" />,
}))

describe('owner-configured storefront content controls', () => {
   it('shows only visible sorted links from the shared provider', () => {
      const content = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            header: defaultContent.menus.header
               .toReversed()
               .map((x, i) => ({ ...x, visible: i !== 0, sortOrder: i })),
         },
      }
      render(
         <ContentProvider document={{ revision: 'r1', content }}>
            <ContentMenu region="header" />
            <ContentPreview content={content} region="header" />
         </ContentProvider>
      )
      const nav = screen.getByRole('navigation', { name: 'منوی سربرگ' })
      const links = within(nav).getAllByRole('link')
      expect(links.map((x) => x.textContent)).toEqual([
         'درباره ما',
         'بلاگ',
         'همه محصولات',
         'شگفت‌انگیزها',
      ])
      expect(
         screen.getByRole('navigation', { name: 'پیش‌نمایش سربرگ' })
      ).toBeInTheDocument()
   })
   it('groups footer links without changing source order', () => {
      const content = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            footer: defaultContent.menus.footer.map((x, i) => ({
               ...x,
               group: i === 0 ? '' : 'راهنما',
               icon: i === 0 ? ('none' as const) : x.icon,
            })),
         },
      }
      render(
         <ContentProvider document={{ revision: 'r1', content }}>
            <ContentMenu region="footer" />
         </ContentProvider>
      )
      expect(
         screen.getByRole('heading', { name: 'لینک‌های فروشگاه' })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('heading', { name: 'راهنما' })
      ).toBeInTheDocument()
   })
   it('renders the default footer as three independently keyed desktop columns', () => {
      render(
         <ContentProvider
            document={{ revision: 'footer-default', content: defaultContent }}
         >
            <Footer />
         </ContentProvider>
      )
      const nav = screen.getByRole('navigation', { name: 'پیوندهای فروشگاه' })
      const columns = nav.querySelector('div[class*="sm:grid"]')
      expect(columns?.children).toHaveLength(3)
      expect(columns).toHaveClass('lg:grid-cols-3')
      expect(
         screen.getAllByRole('heading', { name: 'خدمات مشتریان' })
      ).toHaveLength(2)
      expect(
         screen.getAllByRole('heading', { name: 'راهنمای خرید' })
      ).toHaveLength(2)
      expect(
         screen.getAllByRole('heading', { name: 'درباره ما' })
      ).toHaveLength(2)
   })
   it('renders optional footer icons through the safe no-icon fallback', () => {
      render(
         <FooterLinkGroups
            groups={[
               {
                  id: 'legacy-test',
                  title: 'مجموعة',
                  links: [{ id: 'link-test', title: 'رابط', href: '/contact' }],
               },
            ]}
         />
      )
      expect(screen.getAllByRole('link', { name: 'رابط' })).toHaveLength(2)
   })
   it('uses one or two grid columns when the footer has fewer groups', () => {
      const group = {
         id: 'one',
         title: 'اول',
         links: [{ id: 'link-1', title: 'پیوند', href: '/about' }],
      }
      const { unmount } = render(<FooterLinkGroups groups={[group]} />)
      expect(
         screen
            .getByRole('navigation', { name: 'پیوندهای فروشگاه' })
            .querySelector('div[class*="sm:grid"]')
      ).toHaveClass('sm:grid-cols-1')
      unmount()
      render(
         <FooterLinkGroups
            groups={[group, { ...group, id: 'two', title: 'دوم' }]}
         />
      )
      const grid = screen
         .getByRole('navigation', { name: 'پیوندهای فروشگاه' })
         .querySelector('div[class*="sm:grid"]')
      expect(grid).toHaveClass('sm:grid-cols-2')
      expect(grid).not.toHaveClass('lg:grid-cols-3')
   })
   it('restricts LinkPicker values and provides safe local route suggestions', () => {
      const changed = vi.fn()
      const emptyLink = render(<LinkPicker value="" onChange={changed} />)
      expect(
         within(emptyLink.container).getByText(
            'مسیر داخلی یا HTTPS امن وارد کنید.'
         )
      ).toBeInTheDocument()
      emptyLink.unmount()
      render(<LinkPicker value="//evil.example" onChange={changed} />)
      expect(screen.getByText(/فقط مسیر داخلی/)).toBeInTheDocument()
      const input = screen.getByLabelText('پیوند امن')
      fireEvent.change(input, { target: { value: '/contact' } })
      expect(changed).toHaveBeenCalledWith('/contact')
      expect(
         document.querySelector('datalist option[value="/contact"]')
      ).toHaveTextContent('تماس با ما')
   })
   it('opens the icon browser and picks any lucide icon', async () => {
      const changed = vi.fn()
      render(<IconPicker value="bag" onChange={changed} />)
      const user = userEvent.setup()
      await user.click(screen.getByRole('button', { name: 'آیکن' }))
      await user.type(
         await screen.findByPlaceholderText(/جستجوی آیکن/),
         'خانه'
      )
      await user.click(await screen.findByRole('button', { name: 'home' }))
      expect(changed).toHaveBeenCalledWith('lucide:home')
      const emptyIcon = render(<ContentIcon name="none" />)
      expect(emptyIcon.container.querySelector('svg')).toBeNull()
   })
   it('uses revision-aware announcement dismissal so edits show again', () => {
      const content = {
         ...defaultContent,
         announcement: {
            ...defaultContent.announcement,
            enabled: true,
            text: 'اطلاعیه تازه',
         },
      }
      const first: ContentDocument = { revision: 'rev-1', content }
      const second: ContentDocument = {
         revision: 'rev-2',
         content: {
            ...content,
            announcement: { ...content.announcement, text: 'ویرایش اطلاعیه' },
         },
      }
      const { rerender } = render(
         <ContentProvider document={first}>
            <PromoTopBanner />
         </ContentProvider>
      )
      expect(screen.getByText('اطلاعیه تازه')).toBeInTheDocument()
      fireEvent.click(
         screen.getByRole('button', { name: 'بستن نوار اطلاع‌رسانی' })
      )
      expect(screen.queryByText('اطلاعیه تازه')).not.toBeInTheDocument()
      rerender(
         <ContentProvider document={second}>
            <PromoTopBanner />
         </ContentProvider>
      )
      expect(screen.getByText('ویرایش اطلاعیه')).toBeInTheDocument()
   })
   it('shares confirmed contacts, social profiles and trust badge links across the public contact/footer blocks', () => {
      const content = {
         ...defaultContent,
         contact: {
            email: 'hello@example.test',
            phone: '+201234567890',
            hours: '۹ تا ۱۷',
            address: 'نشانی نمونه',
         },
         socials: [
            {
               id: 'social-1',
               label: 'شبکه آزمایشی',
               href: 'https://social.example/shop',
               icon: 'instagram' as const,
            },
         ],
         trust: [
            {
               id: 'trust-1',
               label: 'نشان آزمایشی',
               href: 'https://verify.example/store',
               image: '/uploads/badge.webp',
            },
         ],
      }
      const document = { revision: 'confirmed-test', content }
      const { rerender } = render(
         <ContentProvider document={document}>
            <ContactDetails extended />
         </ContentProvider>
      )
      expect(
         screen.getByRole('link', { name: 'hello@example.test' })
      ).toHaveAttribute('href', 'mailto:hello@example.test')
      expect(
         screen.getByRole('link', { name: '+201234567890' })
      ).toHaveAttribute('href', 'tel:+201234567890')
      expect(
         screen.getByRole('link', { name: 'شبکه آزمایشی' })
      ).toHaveAttribute('href', 'https://social.example/shop')
      expect(
         screen.getByRole('link', { name: 'نشان آزمایشی' })
      ).toHaveAttribute('href', 'https://verify.example/store')
      rerender(
         <ContentProvider document={document}>
            <Footer />
         </ContentProvider>
      )
      expect(
         screen.getByRole('link', { name: 'شبکه آزمایشی' })
      ).toHaveAttribute('rel', 'noopener noreferrer')
      expect(
         screen.getByRole('img', { name: 'نشان آزمایشی' })
      ).toBeInTheDocument()
      expect(
         screen.getByRole('navigation', { name: 'پیوندهای فروشگاه' })
      ).toBeInTheDocument()
   })
   it('uses the CMS category icon only when no approved image is available', () => {
      const view = render(
         <CategoryArtwork
            image={null}
            label="کتاب‌ها"
            iconName="bag"
            sizes="32px"
         />
      )
      expect(
         view.container.querySelector('.lucide-shopping-bag')
      ).toBeInTheDocument()
   })
   it('rechecks scheduled announcements at the minute boundary', () => {
      vi.useFakeTimers()
      const content = {
         ...defaultContent,
         announcement: {
            ...defaultContent.announcement,
            enabled: true,
            text: 'آغاز زمان‌بندی',
            startsAt: new Date(Date.now() + 30_000).toISOString(),
         },
      }
      render(
         <ContentProvider document={{ revision: 'clock-test', content }}>
            <PromoTopBanner />
         </ContentProvider>
      )
      expect(screen.queryByText('آغاز زمان‌بندی')).not.toBeInTheDocument()
      act(() => {
         vi.advanceTimersByTime(60_000)
      })
      expect(screen.getByText('آغاز زمان‌بندی')).toBeInTheDocument()
   })
})
