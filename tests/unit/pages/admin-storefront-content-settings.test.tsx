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
it('renders the owner-only settings form with live category options', async () => {
   gate.actor = { id: 'owner', roles: ['owner'] }
   prismaMock.appSetting.findUnique.mockResolvedValue(null)
   prismaMock.category.findMany.mockResolvedValue([
      { id: 'cat-1', title: 'زیورآلات' },
   ])
   const page = await StoreContentSettingsPage()
   // The async server component returns the known two-child fragment shape.
   // eslint-disable-next-line unicorn/better-dom-traversing -- Server component fragment children are the intended test seam.
   expect(page.props.children[1].props.categories).toEqual([
      { id: 'cat-1', title: 'زیورآلات' },
   ])
})
it.each([null, { id: 'staff', roles: ['admin'] }])(
   'hides the configuration page from actors without owner settings access',
   async (actor) => {
      gate.actor = actor
      await expect(StoreContentSettingsPage()).rejects.toThrow('NOT_FOUND')
   }
)
