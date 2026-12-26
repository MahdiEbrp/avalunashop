/**
 * The settings sub-nav on mobile: every destination stays reachable in one
 * horizontally scrollable row. Groups used to render as columns inside the
 * scroll row, stacking their items into three rows and clipping the last
 * labels («سیاست ورود و ث…») with «کلیدها و تنظیمات» off-screen entirely.
 */
import { SettingsLayout } from '@/components/admin/shared/settings-layout'
import { render, screen } from '@testing-library/react'

const renderLayout = async () =>
   render(
      await SettingsLayout({
         children: <p>content</p>,
         currentPath: '/admin/settings/content',
         roles: ['owner'],
      })
   )

describe('settings sub-nav', () => {
   it('renders every destination for an owner, labels untruncated', async () => {
      await renderLayout()

      for (const label of [
         'محتوای فروشگاه',
         'منوی دسته‌بندی‌ها',
         'مالیات',
         'درگاه‌های پرداخت',
         'ارسال و موقعیت‌ها',
         'سیاست ورود و ثبت‌نام',
         'کلیدها و تنظیمات',
      ]) {
         const link = screen.getByRole('link', { name: label })
         /* Full label on one line, never squeezed by the scroll row. */
         expect(link.className).toContain('whitespace-nowrap')
         expect(link.className).toContain('shrink-0')
      }
   })

   it('lays groups out as rows inside one scrollable strip on mobile', async () => {
      await renderLayout()

      const link = screen.getByRole('link', { name: 'کلیدها و تنظیمات' })
      const group = link.parentElement
      const strip = group?.parentElement

      /* A column group is what stacked items into clipped rows. */
      expect(group?.className).toContain('flex')
      expect(group?.className).toContain('lg:block')
      expect(strip?.className).toContain('overflow-x-auto')
      expect(strip?.className).toContain('max-w-full')
   })

   it('marks the current destination', async () => {
      await renderLayout()

      expect(
         screen.getByRole('link', { name: 'محتوای فروشگاه' })
      ).toHaveAttribute('aria-current', 'page')
      expect(
         screen.getByRole('link', { name: 'کلیدها و تنظیمات' })
      ).not.toHaveAttribute('aria-current')
   })
})
