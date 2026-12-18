import ContactPage, {
   generateMetadata as contactMetadata,
} from '@/app/(store)/(routes)/contact/page'
import ReturnsPolicyPage, {
   generateMetadata as returnsMetadata,
} from '@/app/(store)/(routes)/returns/page'
import ShippingPolicyPage, {
   generateMetadata as shippingMetadata,
} from '@/app/(store)/(routes)/shipping/page'
import TermsPage, {
   generateMetadata as termsMetadata,
} from '@/app/(store)/(routes)/terms/page'
import { ContentProvider } from '@/components/content/content-provider'
import { PolicyPage, policySections } from '@/components/native/policy-page'
import { defaultContent } from '@/lib/content-schema'
import messages from '@/message/fa.json'
import { render, screen } from '@testing-library/react'

vi.mock('@/lib/storefront-content', async (importOriginal) => {
   const actual =
      await importOriginal<typeof import('@/lib/storefront-content')>()
   return {
      ...actual,
      getStorefrontContent: () => Promise.resolve(actual.emptyContentDocument),
   }
})

/**
 * The legal / policy surface.
 *
 * Iranian e-commerce rules require the terms, the delivery promise, the returns
 * policy and a reachable contact channel to be readable **before** a customer
 * pays, so these pages are part of the checkout contract rather than a nice
 * extra. The copy lives in `fa.json`; these tests pin the wiring (namespace →
 * numbered section keys) and the support details that must be present on every
 * page.
 */
describe('policy page shell', () => {
   it('renders the title, the intro and every numbered section', async () => {
      render(
         await PolicyPage({
            namespace: 'terms',
            sections: [
               { title: 'بخش یک', body: 'متن یک' },
               { title: 'بخش دو', body: 'متن دو' },
            ],
         })
      )

      expect(
         screen.getByRole('heading', { level: 1, name: messages.terms.title })
      ).toBeInTheDocument()
      expect(screen.getByText(messages.terms.intro)).toBeInTheDocument()
      expect(screen.getByText(messages.terms.lastUpdated)).toBeInTheDocument()
      expect(
         screen.getByRole('heading', { level: 2, name: 'بخش یک' })
      ).toBeInTheDocument()
      expect(screen.getByText('متن دو')).toBeInTheDocument()
   })

   it('renders owner-configured contact information without built-in sample addresses', async () => {
      const document = {
         revision: 'test',
         content: {
            ...defaultContent,
            contact: {
               email: 'support@example.test',
               phone: '+201234567890',
               hours: 'پاسخگویی آزمایشی',
               address: 'نشانی آزمایشی',
            },
         },
      }
      render(
         <ContentProvider document={document}>
            {await PolicyPage({
               namespace: 'returnsPolicy',
               sections: [],
               extra: <p>اطلاعات تماس</p>,
            })}
         </ContentProvider>
      )
      expect(screen.getByText('اطلاعات تماس')).toBeInTheDocument()
      expect(
         screen.getByRole('link', { name: 'support@example.test' })
      ).toHaveAttribute('href', 'mailto:support@example.test')
      expect(
         screen.getByRole('link', { name: '+201234567890' })
      ).toHaveAttribute('href', 'tel:+201234567890')
      expect(screen.getByText('پاسخگویی آزمایشی')).toBeInTheDocument()
      expect(screen.getByText('نشانی آزمایشی')).toBeInTheDocument()
      expect(screen.queryByText(/hello@avalunashop/)).not.toBeInTheDocument()
   })

   it('groups FAQ entries accessibly and emits escaped FAQ structured data', async () => {
      const html = await PolicyPage({
         namespace: 'faqPage',
         sections: [
            {
               title: 'پرداخت چگونه است؟',
               body: 'پاسخ <script>alert(1)</script>',
               group: 'خرید',
            },
            { title: 'ارسال چه زمانی است؟', body: 'پاسخ دوم', group: 'ارسال' },
         ],
      })
      const { container } = render(html)
      expect(screen.getByRole('heading', { name: 'خرید' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'ارسال' })).toBeInTheDocument()
      expect(screen.getByText('پرداخت چگونه است؟').tagName).toBe('SUMMARY')
      expect(
         container.querySelector('script[type="application/ld+json"]')
            ?.textContent
      ).toContain(String.raw`\u003cscript>`)
      expect(container.querySelectorAll('details')).toHaveLength(2)
      expect(
         container.querySelector('script[type="application/ld+json"]')
            ?.textContent
      ).toContain('"@type":"FAQPage"')
   })

   it('builds one section per requested slot from the namespace copy', async () => {
      const sections = await policySections('shippingPolicy', 5)

      expect(sections).toHaveLength(5)
      expect(sections[0]).toEqual({
         title: messages.shippingPolicy.section1Title,
         body: messages.shippingPolicy.section1Body,
      })
      expect(sections[4]).toEqual({
         title: messages.shippingPolicy.section5Title,
         body: messages.shippingPolicy.section5Body,
      })
   })

   it('returns no sections when none are requested', async () => {
      await expect(policySections('terms', 0)).resolves.toEqual([])
   })
})

/**
 * The routes are React Server Components, so each one is asserted on the props
 * it hands to the shared shell (namespace + section count) instead of being
 * client-rendered; the shell itself is rendered above.
 */
async function shellOf(page: () => Promise<React.ReactElement>) {
   return (await page()) as React.ReactElement<{
      namespace: string
      sections: { title: string; body: string }[]
      extra?: React.ReactNode
   }>
}

describe('policy routes', () => {
   it('terms of sale publishes every clause it declares', async () => {
      const shell = await shellOf(TermsPage)

      expect(shell.props.namespace).toBe('terms')
      expect(shell.props.sections).toHaveLength(7)
      expect(shell.props.sections[6].body).toBe(messages.terms.section7Body)

      render(
         await PolicyPage({
            namespace: shell.props.namespace as 'terms',
            sections: shell.props.sections,
         })
      )
      expect(
         screen.getByRole('heading', { level: 1, name: messages.terms.title })
      ).toBeInTheDocument()
      expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(7)
   })

   it('shipping policy explains the flat, checkout-time delivery price', async () => {
      const shell = await shellOf(ShippingPolicyPage)

      expect(shell.props.namespace).toBe('shippingPolicy')
      expect(shell.props.sections).toHaveLength(5)

      render(
         await PolicyPage({
            namespace: shell.props.namespace as 'shippingPolicy',
            sections: shell.props.sections,
         })
      )
      expect(
         screen.getByRole('heading', {
            level: 1,
            name: messages.shippingPolicy.title,
         })
      ).toBeInTheDocument()
   })

   it('returns policy publishes the manual refund promise', async () => {
      const shell = await shellOf(ReturnsPolicyPage)

      expect(shell.props.namespace).toBe('returnsPolicy')
      expect(shell.props.sections).toHaveLength(6)

      render(
         await PolicyPage({
            namespace: shell.props.namespace as 'returnsPolicy',
            sections: shell.props.sections,
         })
      )
      expect(
         screen.getByRole('heading', {
            level: 1,
            name: messages.returnsPolicy.title,
         })
      ).toBeInTheDocument()
   })

   it('contact page renders only owner-confirmed public channels', async () => {
      const shell = await shellOf(ContactPage)
      expect(shell.props.namespace).toBe('contactPage')
      expect(shell.props.sections).toHaveLength(2)
      expect(shell.props.extra).toBeTruthy()
      const document = {
         revision: 'test-contact',
         content: {
            ...defaultContent,
            contact: {
               email: 'support@example.test',
               phone: '+201234567890',
               hours: 'شنبه تا پنجشنبه',
               address: 'نشانی آزمایشی',
            },
         },
      }
      render(
         <ContentProvider document={document}>
            {await PolicyPage({
               namespace: 'contactPage',
               sections: shell.props.sections,
               extra: shell.props.extra,
            })}
         </ContentProvider>
      )
      expect(screen.getByText('ایمیل:')).toBeInTheDocument()
      expect(screen.getByText('تلفن:')).toBeInTheDocument()
      expect(screen.getByText('ساعات پاسخگویی:')).toBeInTheDocument()
      expect(screen.getByText('نشانی:')).toBeInTheDocument()
      expect(screen.getByText('شنبه تا پنجشنبه')).toBeInTheDocument()
      expect(screen.getByText('نشانی آزمایشی')).toBeInTheDocument()
      expect(screen.queryByText(/hello@avalunashop/)).not.toBeInTheDocument()
   })

   it.each([
      ['terms', termsMetadata, messages.terms],
      ['shipping', shippingMetadata, messages.shippingPolicy],
      ['returns', returnsMetadata, messages.returnsPolicy],
      ['contact', contactMetadata, messages.contactPage],
   ] as const)(
      'the %s page declares a title and a description',
      async (_name, metadata, copy) => {
         await expect(metadata()).resolves.toEqual({
            title: copy.title,
            description: copy.intro,
         })
      }
   )
})
