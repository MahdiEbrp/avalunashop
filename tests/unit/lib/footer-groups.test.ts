import {
   type StorefrontContent,
   contentSchema,
   defaultContent,
} from '@/lib/content-schema'
import { groupFooterLinks } from '@/lib/footer-groups'

const withItems = (
   items: {
      id: string
      href: string
      group: string
      sortOrder?: number
      visible?: boolean
   }[],
   groups = defaultContent.footerGroups
): StorefrontContent => ({
   ...defaultContent,
   footerGroups: groups,
   menus: {
      ...defaultContent.menus,
      footer: items.map((item, index) => ({
         ...defaultContent.menus.footer[0],
         id: item.id,
         label: item.id,
         href: item.href,
         group: item.group,
         sortOrder: item.sortOrder ?? index,
         visible: item.visible ?? true,
      })),
   },
})

describe('footer column resolution', () => {
   it('renders default links in three sorted, nonempty columns', () => {
      const columns = groupFooterLinks(defaultContent)
      expect(columns.map(({ id }) => id)).toEqual(['support', 'guide', 'about'])
      expect(columns.map(({ links }) => links.length)).toEqual([3, 4, 3])
      expect(columns[0].links.map(({ href }) => href)).toEqual([
         '/faq',
         '/profile/orders',
         '/profile/tickets',
      ])
   })

   it('maps legacy empty groups by known href without persisting a migration', () => {
      const old = {
         ...defaultContent,
         menus: {
            ...defaultContent.menus,
            footer: defaultContent.menus.footer.map((item) => ({
               ...item,
               group: '',
            })),
         },
      }
      const parsed = contentSchema.parse({ ...old, footerGroups: undefined })
      expect(groupFooterLinks(parsed).map(({ id }) => id)).toEqual([
         'support',
         'guide',
         'about',
      ])
      expect(parsed.menus.footer.every((item) => item.group === '')).toBe(true)
   })

   it('prefers an ID, then a legacy title, then href, then the first visible group', () => {
      const columns = groupFooterLinks(
         withItems([
            { id: 'id', href: '/shipping', group: 'about' },
            { id: 'title', href: '/faq', group: 'راهنمای خرید' },
            { id: 'mapped', href: '/returns', group: '' },
            { id: 'unmapped', href: '/other', group: '' },
         ])
      )
      expect(
         columns.map(({ id, links }) => [id, links.map((item) => item.id)])
      ).toEqual([
         ['support', ['unmapped']],
         ['guide', ['title', 'mapped']],
         ['about', ['id']],
      ])
   })

   it('does not leak links belonging to hidden groups (including old empty-group links)', () => {
      const groups = defaultContent.footerGroups.map((group) =>
         group.id === 'guide' ? { ...group, visible: false } : group
      )
      const columns = groupFooterLinks(
         withItems(
            [
               { id: 'hidden-id', href: '/other', group: 'guide' },
               { id: 'hidden-title', href: '/other', group: 'راهنمای خرید' },
               { id: 'hidden-href', href: '/terms', group: '' },
               { id: 'visible', href: '/about', group: '' },
               {
                  id: 'invisible-item',
                  href: '/about',
                  group: 'about',
                  visible: false,
               },
            ],
            groups
         )
      )
      expect(columns.map(({ links }) => links.map(({ id }) => id))).toEqual([
         ['visible'],
      ])
   })

   it('keeps unknown legacy names together at the end even if titles coincide with IDs', () => {
      const columns = groupFooterLinks(
         withItems([
            { id: 'legacy-a', href: '/other', group: 'پیوندهای ویژه' },
            { id: 'known', href: '/faq', group: 'support' },
            { id: 'legacy-b', href: '/next', group: 'پیوندهای ویژه' },
         ])
      )
      expect(columns.map(({ id }) => id)).toEqual([
         'support',
         'legacy:پیوندهای ویژه',
      ])
      expect(columns[1].links.map(({ id }) => id)).toEqual([
         'legacy-a',
         'legacy-b',
      ])
   })

   it('sorts groups by order, links by order and omits empty configured groups', () => {
      const orders: Record<string, number> = { about: 0, support: 1, guide: 2 }
      const groups = defaultContent.footerGroups.map((group) => ({
         ...group,
         sortOrder: orders[group.id],
      }))
      const columns = groupFooterLinks(
         withItems(
            [
               { id: 'last', href: '/faq', group: 'support', sortOrder: 9 },
               { id: 'first', href: '/other', group: 'support', sortOrder: 1 },
               { id: 'about', href: '/about', group: 'about' },
            ],
            groups
         )
      )
      expect(columns.map(({ id }) => id)).toEqual(['about', 'support'])
      expect(columns[1].links.map(({ id }) => id)).toEqual(['first', 'last'])
   })

   it('hides ungrouped unknown links if all groups are hidden but preserves named legacy columns', () => {
      const groups = defaultContent.footerGroups.map((group) => ({
         ...group,
         visible: false,
      }))
      expect(
         groupFooterLinks(
            withItems(
               [
                  { id: 'empty', href: '/other', group: '' },
                  { id: 'legacy', href: '/other', group: 'نام قدیمی' },
               ],
               groups
            )
         ).map(({ id }) => id)
      ).toEqual(['legacy:نام قدیمی'])
   })
})
