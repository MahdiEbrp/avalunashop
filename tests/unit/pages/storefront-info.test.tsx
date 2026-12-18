import AboutPage, {
   generateMetadata as aboutMetadata,
} from '@/app/(store)/(routes)/about/page'
import FaqPage, {
   generateMetadata as faqMetadata,
} from '@/app/(store)/(routes)/faq/page'
import { PolicyPage } from '@/components/native/policy-page'
import messages from '@/message/fa.json'
import { render, screen } from '@testing-library/react'
import type { ComponentProps, ReactElement } from 'react'

describe('public storefront information routes', () => {
   it.each([
      {
         page: AboutPage,
         metadata: aboutMetadata,
         copy: messages.aboutPage,
         sections: 2,
      },
      {
         page: FaqPage,
         metadata: faqMetadata,
         copy: messages.faqPage,
         sections: 5,
      },
   ])(
      'renders $copy.title with metadata and no invented update date',
      async ({ page, metadata, copy, sections }) => {
         const shell = (await page()) as ReactElement<
            ComponentProps<typeof PolicyPage>
         >
         const { container } = render(await PolicyPage(shell.props))
         expect(
            screen.getByRole('heading', { level: 1, name: copy.title })
         ).toBeInTheDocument()
         if (page === FaqPage)
            expect(screen.getAllByRole('group')).toHaveLength(sections)
         else
            expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(
               sections
            )
         expect(screen.getByText(copy.intro)).toBeInTheDocument()
         expect(container.querySelector('[dir="rtl"]')).toBeInTheDocument()
         expect(shell.props.showUpdated).toBe(false)
         await expect(metadata()).resolves.toEqual({
            title: copy.title,
            description: copy.intro,
         })
      }
   )

   it('connects the about page to the FAQ', async () => {
      const shell = (await AboutPage()) as ReactElement<
         ComponentProps<typeof PolicyPage>
      >
      render(await PolicyPage(shell.props))
      expect(
         screen.getByRole('link', { name: messages.aboutPage.guideLink })
      ).toHaveAttribute('href', '/faq')
   })

   it('links FAQ answers to the existing policy and support destinations', async () => {
      const shell = (await FaqPage()) as ReactElement<
         ComponentProps<typeof PolicyPage>
      >
      render(await PolicyPage(shell.props))
      for (const [label, href] of [
         [messages.faqPage.shippingLink, '/shipping'],
         [messages.faqPage.returnsLink, '/returns'],
         [messages.faqPage.contactLink, '/contact'],
         [messages.faqPage.ordersLink, '/profile/orders'],
      ]) {
         expect(screen.getByRole('link', { name: label })).toHaveAttribute(
            'href',
            href
         )
      }
   })
})
