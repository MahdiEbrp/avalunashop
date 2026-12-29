import StoreContentSettingsPage from '@/app/admin/(dashboard)/settings/content/page'

import { prismaMock } from '../support/db'

const gate = vi.hoisted(() => ({
   actor: null as null | { id: string; roles: string[] },
}))
vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('@/lib/require-permission', async (original) => ({
   ...(await original<typeof import('@/lib/require-permission')>()),
   adminActor: () => Promise.resolve(gate.actor),
}))
vi.mock('next/headers', () => ({
   headers: () => Promise.resolve(new Headers()),
}))
vi.mock('next/navigation', () => ({
   notFound: () => {
      throw new Error('NOT_FOUND')
   },
}))
it('renders the owner-only settings form with the stored document', async () => {
   gate.actor = { id: 'owner', roles: ['owner'] }
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   const page = await StoreContentSettingsPage({})
   // The async server component returns the known two-child fragment shape.
   // The form no longer takes live category options; it is seeded with the
   // stored content document and the editable-page defaults.
   const formProps =
      // eslint-disable-next-line unicorn/better-dom-traversing -- Inspect server element props without rendering its async layout.
      page.props.children.props.children[1].props
   expect(formProps.initialDocument).toBeDefined()
   expect(formProps.pageDefaults).toBeDefined()
   expect(formProps.initialTab).toBeDefined()
})
it('selects the requested content tab without changing the document', async () => {
   gate.actor = { id: 'owner', roles: ['owner'] }
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.category.findMany.mockResolvedValue([])
   const page = await StoreContentSettingsPage({
      searchParams: Promise.resolve({ tab: 'footer' }),
   })
   // eslint-disable-next-line unicorn/better-dom-traversing -- Inspect server element props without rendering its async layout.
   expect(page.props.children.props.children[1].props.initialTab).toBe('footer')
})
it.each([null, { id: 'staff', roles: ['admin'] }])(
   'hides the configuration page from actors without owner settings access',
   async (actor) => {
      gate.actor = actor
      await expect(StoreContentSettingsPage({})).rejects.toThrow('NOT_FOUND')
   }
)
