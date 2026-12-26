import {
   announcementVisible,
   appBannerHref,
   appBannerVisible,
   contentSchema,
   defaultContent,
   isSafeContentLink,
   visibleMenu,
   withDrawerBlog,
} from '@/lib/content-schema'
import { storefrontStructuredData } from '@/lib/storefront-structured-data'
import messages from '@/message/fa.json'

describe('safe storefront content contract', () => {
   it('accepts internal paths and credential-free HTTPS links, including encoded route segments', () => {
      expect(isSafeContentLink('/products?category=cat%2Fid')).toBe(true)
      expect(isSafeContentLink('https://social.example/store')).toBe(true)
      expect(isSafeContentLink('https://user:pass@social.example')).toBe(false)
      expect(isSafeContentLink('javascript:alert(1)')).toBe(false)
      expect(isSafeContentLink('https:example.com')).toBe(false)
      expect(isSafeContentLink('https://[invalid')).toBe(false)
      expect(isSafeContentLink('//outside.example')).toBe(false)
      expect(isSafeContentLink(String.raw`/\outside.example`)).toBe(false)
      expect(isSafeContentLink('/bad route')).toBe(false)
   })

   it('parses saved pre-T4 documents without footerGroups and rejects duplicate group IDs', () => {
      const old: Record<string, unknown> = { ...defaultContent }
      delete old.footerGroups
      const parsed = contentSchema.parse(old)
      expect(parsed.footerGroups).toEqual(defaultContent.footerGroups)
      expect(parsed.menus.footer).toEqual(defaultContent.menus.footer)
      const duplicate = {
         ...defaultContent,
         footerGroups: [
            defaultContent.footerGroups[0],
            { ...defaultContent.footerGroups[1], id: 'support' },
         ],
      }
      const result = contentSchema.safeParse(duplicate)
      expect(result.success).toBe(false)
      if (!result.success) {
         expect(result.error.issues).toEqual(
            expect.arrayContaining([
               expect.objectContaining({
                  path: ['footerGroups'],
                  message: 'DUPLICATE_ID',
               }),
            ])
         )
      }
   })

   it('defaults the app banner off, backfills old documents, and requires a store link to enable', () => {
      expect(defaultContent.appBanner).toEqual({
         enabled: false,
         title: '',
         subtitle: '',
         androidUrl: '',
         iosUrl: '',
      })
      expect(appBannerVisible(defaultContent)).toBe(false)
      const old: Record<string, unknown> = { ...defaultContent }
      delete old.appBanner
      expect(contentSchema.parse(old).appBanner).toEqual(
         defaultContent.appBanner
      )
      const enabledNoUrl = {
         ...defaultContent,
         appBanner: { ...defaultContent.appBanner, enabled: true },
      }
      expect(contentSchema.safeParse(enabledNoUrl).success).toBe(false)
      expect(appBannerVisible(enabledNoUrl)).toBe(false)
      const internalUrl = {
         ...defaultContent,
         appBanner: {
            ...defaultContent.appBanner,
            enabled: true,
            androidUrl: '/install',
         },
      }
      expect(contentSchema.safeParse(internalUrl).success).toBe(false)
      const configured = {
         ...defaultContent,
         appBanner: {
            ...defaultContent.appBanner,
            enabled: true,
            androidUrl: 'https://play.example/app',
            iosUrl: 'https://apps.example/app',
         },
      }
      expect(contentSchema.safeParse(configured).success).toBe(true)
      expect(appBannerVisible(configured)).toBe(true)
      expect(appBannerHref(configured, 'ios')).toBe('https://apps.example/app')
      expect(appBannerHref(configured, 'android')).toBe(
         'https://play.example/app'
      )
      expect(appBannerHref(configured, 'other')).toBe(
         'https://play.example/app'
      )
   })

   it('keeps the default contract strict and does not invent contact or trust data', () => {
      expect(contentSchema.parse(defaultContent)).toEqual(defaultContent)
      expect(defaultContent.contact).toEqual({
         email: '',
         phone: '',
         hours: '',
         address: '',
      })
      expect(defaultContent.socials).toEqual([])
      expect(defaultContent.trust).toEqual([])
      expect(
         contentSchema.safeParse({
            ...defaultContent,
            injected: '<svg onload=alert(1)>',
         }).success
      ).toBe(false)
   })

   it('validates the homepage section set/order and safe editable page copy', () => {
      expect(defaultContent.homepage.sections).toHaveLength(10)
      expect(defaultContent.pages).toEqual({})
      const duplicateOrder = {
         ...defaultContent,
         homepage: {
            sections: defaultContent.homepage.sections.map((section, index) =>
               index === 1 ? { ...section, sortOrder: 0 } : section
            ),
         },
      }
      expect(contentSchema.safeParse(duplicateOrder).success).toBe(false)
      const duplicateSectionIds = {
         ...defaultContent,
         homepage: {
            sections: defaultContent.homepage.sections.map((section, index) =>
               index === 1 ? { ...section, id: 'hero' as const } : section
            ),
         },
      }
      expect(contentSchema.safeParse(duplicateSectionIds).success).toBe(false)
      const editablePage = {
         title: 'راهنما',
         intro: 'متن ساده',
         updatedAt: null,
         sections: [
            {
               id: 'section-1',
               heading: 'پرسش',
               body: '<script>alert(1)</script>',
               group: 'خرید',
            },
         ],
      }
      expect(
         contentSchema.safeParse({
            ...defaultContent,
            pages: { faq: editablePage },
         }).success
      ).toBe(true)
      expect(
         contentSchema.safeParse({
            ...defaultContent,
            pages: {
               faq: {
                  ...editablePage,
                  sections: [
                     ...editablePage.sections,
                     { ...editablePage.sections[0], id: 'section-1' },
                  ],
               },
            },
         }).success
      ).toBe(false)
   })

   it('rejects invalid announcement text and inverted schedules', () => {
      expect(
         contentSchema.safeParse({
            ...defaultContent,
            announcement: {
               ...defaultContent.announcement,
               enabled: true,
               text: '  ',
            },
         }).success
      ).toBe(false)
      expect(
         contentSchema.safeParse({
            ...defaultContent,
            announcement: {
               ...defaultContent.announcement,
               startsAt: '2026-01-02T00:00:00Z',
               endsAt: '2026-01-01T00:00:00Z',
            },
         }).success
      ).toBe(false)
      expect(
         contentSchema.safeParse({
            ...defaultContent,
            announcement: {
               ...defaultContent.announcement,
               href: 'javascript:alert(1)',
            },
         }).success
      ).toBe(false)
   })

   it('requires unique menu identities and all invariant bottom actions', () => {
      const dupeMenu = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            header: [
               defaultContent.menus.header[0],
               { ...defaultContent.menus.header[0], label: 'duplicate' },
            ],
         },
      }
      expect(contentSchema.safeParse(dupeMenu).success).toBe(false)
      const unsafeAction = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            header: [
               { ...defaultContent.menus.header[0], action: 'cart' as const },
            ],
         },
      }
      expect(contentSchema.safeParse(unsafeAction).success).toBe(false)
      const missingCart = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            bottom: defaultContent.menus.bottom.filter(
               (x) => x.action !== 'cart'
            ),
         },
      }
      expect(contentSchema.safeParse(missingCart).success).toBe(false)
      const hiddenAccount = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            bottom: defaultContent.menus.bottom.map((x) =>
               x.action === 'account' ? { ...x, visible: false } : x
            ),
         },
      }
      expect(contentSchema.safeParse(hiddenAccount).success).toBe(false)
      const duplicatedSocial = {
         ...defaultContent,
         socials: [
            {
               id: 'ig',
               label: 'شبکه',
               href: 'https://social.example',
               icon: 'link' as const,
            },
            { id: 'ig', label: 'دوم', href: '/', icon: 'link' as const },
         ],
      }
      expect(contentSchema.safeParse(duplicatedSocial).success).toBe(false)
      const duplicatedTrust = {
         ...defaultContent,
         trust: [
            { id: 't', label: 'A', href: '/', image: '/badge.webp' },
            { id: 't', label: 'B', href: '/', image: '/badge.webp' },
         ],
      }
      expect(contentSchema.safeParse(duplicatedTrust).success).toBe(false)
   })

   it('sorts visible menu items deterministically and checks schedule boundaries', () => {
      const content = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            header: defaultContent.menus.header.map((item, index) => ({
               ...item,
               sortOrder: 5 - index,
               visible: index !== 1,
            })),
         },
      }
      const menu = visibleMenu(content, 'header')
      expect(menu.every((item) => item.visible)).toBe(true)
      expect(menu.map((item) => item.sortOrder)).toEqual(
         [...menu.map((item) => item.sortOrder)].toSorted((a, b) => a - b)
      )
      const scheduled = {
         ...defaultContent,
         announcement: {
            ...defaultContent.announcement,
            enabled: true,
            text: 'پیشنهاد',
            startsAt: '2026-01-01T00:00:00Z',
            endsAt: '2026-01-02T00:00:00Z',
         },
      }
      expect(
         announcementVisible(scheduled, Date.parse('2026-01-01T00:00:00Z'))
      ).toBe(true)
      expect(
         announcementVisible(scheduled, Date.parse('2026-01-02T00:00:00Z'))
      ).toBe(false)
      expect(announcementVisible(defaultContent, Date.now())).toBe(false)
   })

   it('exposes verified contact and social data in JSON-LD only when configured', () => {
      expect(
         storefrontStructuredData(
            { revision: 'r1', content: defaultContent },
            'https://shop.example',
            'Shop'
         )
      ).toEqual({
         '@context': 'https://schema.org',
         '@type': 'OnlineStore',
         name: 'Shop',
         url: 'https://shop.example',
      })
      const content = {
         ...defaultContent,
         contact: {
            ...defaultContent.contact,
            email: 'support@example.test',
            phone: '+201234567890',
         },
         socials: [
            {
               id: 'ig',
               label: 'Instagram',
               href: 'https://social.example/shop',
               icon: 'instagram' as const,
            },
         ],
      }
      expect(
         storefrontStructuredData(
            { revision: 'r2', content },
            'https://shop.example',
            'Shop'
         )
      ).toMatchObject({
         sameAs: ['https://social.example/shop'],
         contactPoint: [
            { email: 'support@example.test', telephone: '+201234567890' },
         ],
      })
   })
})

describe('individual public metadata channels', () => {
   it.each([
      [
         { email: 'owner@example.test', phone: '' },
         [{ email: 'owner@example.test' }],
      ],
      [{ email: '', phone: '+201234567890' }, [{ telephone: '+201234567890' }]],
   ])(
      'omits the empty contact channel from structured metadata',
      (contact, expected) => {
         const content = {
            ...defaultContent,
            contact: { ...defaultContent.contact, ...contact },
         }
         expect(
            storefrontStructuredData(
               { revision: 'single-channel', content },
               'https://shop.example',
               'Store'
            )
         ).toMatchObject({ contactPoint: expected })
      }
   )
})

describe('drawer magazine entry and magazine naming', () => {
   it('includes the magazine in the default drawer menu after the shop link', () => {
      const drawer = visibleMenu(defaultContent, 'drawer')
      expect(drawer.map((item) => item.href)).toEqual([
         '/',
         '/products',
         '/blog',
         '/about',
         '/contact',
         '/faq',
      ])
      expect(drawer[2]).toMatchObject({ label: 'مجله', icon: 'book' })
   })

   it('backfills the magazine into a saved drawer without touching admin items', () => {
      const saved = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            drawer: defaultContent.menus.drawer
               .filter((item) => item.href !== '/blog')
               .map((item, index) =>
                  item.href === '/about'
                     ? { ...item, label: 'دربارهٔ ما', sortOrder: index }
                     : { ...item, sortOrder: index }
               ),
         },
      }
      const backfilled = withDrawerBlog(saved)
      expect(
         visibleMenu(backfilled, 'drawer').map((item) => item.href)
      ).toEqual(['/', '/products', '/blog', '/about', '/contact', '/faq'])
      expect(
         backfilled.menus.drawer.find((item) => item.href === '/about')?.label
      ).toBe('دربارهٔ ما')
      expect(contentSchema.safeParse(backfilled).success).toBe(true)
   })

   it('respects an existing hidden magazine item instead of re-adding it', () => {
      const hidden = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            drawer: defaultContent.menus.drawer.map((item) =>
               item.href === '/blog' ? { ...item, visible: false } : item
            ),
         },
      }
      expect(withDrawerBlog(hidden)).toBe(hidden)
      expect(
         visibleMenu(hidden, 'drawer').some((item) => item.href === '/blog')
      ).toBe(false)
   })

   it('does not backfill when the saved drawer already links the magazine under a variant href', () => {
      for (const href of [
         '/blog/',
         '/blog?utm_source=menu',
         'https://www.avalunashop.ir/blog',
      ]) {
         const saved = {
            ...defaultContent,
            menus: {
               ...defaultContent.menus,
               drawer: defaultContent.menus.drawer.map((item) =>
                  item.href === '/blog'
                     ? { ...item, id: 'mag', label: 'مجله آوالونا', href }
                     : item
               ),
            },
         }
         expect(withDrawerBlog(saved)).toBe(saved)
         expect(
            visibleMenu(saved, 'drawer').filter((item) =>
               item.label.includes('مجله')
            )
         ).toHaveLength(1)
      }
   })

   it('collapses an existing duplicate magazine entry, keeping the admin label', () => {
      const saved = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            drawer: [
               ...defaultContent.menus.drawer,
               {
                  id: 'mag',
                  label: 'مجله آوالونا',
                  href: '/blog/',
                  icon: 'book' as const,
                  visible: true,
                  sortOrder: defaultContent.menus.drawer.length,
                  group: '',
                  action: 'link' as const,
               },
            ].map((item) =>
               item.href === '/blog' ? { ...item, id: 'drawer-blog' } : item
            ),
         },
      }
      const deduped = withDrawerBlog(saved)
      const magazine = visibleMenu(deduped, 'drawer').filter((item) =>
         item.label.includes('مجله')
      )
      expect(magazine).toHaveLength(1)
      expect(magazine[0].label).toBe('مجله آوالونا')
      expect(contentSchema.safeParse(deduped).success).toBe(true)
   })

   it('respects a hidden magazine item under a variant href', () => {
      const hidden = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            drawer: defaultContent.menus.drawer.map((item) =>
               item.href === '/blog'
                  ? { ...item, href: '/blog/', visible: false }
                  : item
            ),
         },
      }
      expect(withDrawerBlog(hidden)).toBe(hidden)
   })

   it('names the magazine after the brand, not آی‌والا', () => {
      expect(messages.home.magTitle).toBe('مجله آوالونا | مجله سبک زندگی')
      expect(messages.mainNav.blog).toBe('مجله آوالونا')
      expect(JSON.stringify(messages)).not.toContain('آی‌والا')
   })
})
