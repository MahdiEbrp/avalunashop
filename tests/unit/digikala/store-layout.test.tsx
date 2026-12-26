import { StorefrontShell } from '@/components/layout/storefront-shell'
import { render, screen } from '@testing-library/react'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/server', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/server')>()
   const { connection } = await import('../support/connection')

   return { ...actual, connection }
})
vi.mock('next/navigation', async (importOriginal) => {
   const actual = await importOriginal<typeof import('next/navigation')>()
   const navigation = await import('../support/navigation')

   return { ...actual, ...navigation }
})

beforeEach(() => {
   prismaMock.installationState.findUnique.mockResolvedValue({
      completedAt: new Date('2026-01-01T00:00:00.000Z'),
   })
})

const category = {
   id: 'c1',
   title: 'کفش',
   parentId: null, sortOrder: 0, productCount: 7,
}

describe('storefront layout category rail', () => {

   it('loads independently limited previews instead of a global candidate window', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([category]).mockResolvedValueOnce([
         { categoryId: 'c1', id: 'p1', title: 'Product 1' },
      ])
      render(await StorefrontShell({ children: <p>store child</p> }))
      expect(screen.getByText('store child')).toBeInTheDocument()
      expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(2)
      expect(prismaMock.product.findMany).not.toHaveBeenCalled()
      expect(screen.getByRole('navigation', { name: 'نوار پایین سایت' })).toBeInTheDocument()
   })

   it('renders the shell without a rail when the category query fails', async () => {
      prismaMock.$queryRaw.mockRejectedValue(new Error('db down'))

      render(await StorefrontShell({ children: <p>store child</p> }))

      expect(screen.getByText('store child')).toBeInTheDocument()
      expect(prismaMock.product.findMany).not.toHaveBeenCalled()
   })

   it('renders the shell when the product preview query fails', async () => {
      prismaMock.$queryRaw.mockResolvedValueOnce([category]).mockRejectedValueOnce(new Error('db down'))

      render(await StorefrontShell({ children: <p>store child</p> }))

      expect(screen.getByText('store child')).toBeInTheDocument()
   })
})

it('applies persisted menu-only hiding without changing category eligibility queries', async () => {
   prismaMock.$queryRaw.mockResolvedValue([category])
   prismaMock.appSetting.findUnique.mockResolvedValue({ kind: 'Setting', isActive: true, value: JSON.stringify([{ categoryId: 'c1', showInMenu: false, sortOrder: 0 }]) })
   render(await StorefrontShell({ children: <p>store child</p> }))
   expect(screen.queryByRole('button', { name: 'دسته‌بندی کالاها' })).not.toBeInTheDocument()
   expect(screen.getByText('store child')).toBeInTheDocument()
   expect(prismaMock.category.update).not.toHaveBeenCalled()
   expect(prismaMock.$queryRaw).toHaveBeenCalled()
})

it('does not request product previews for branches or menu-hidden roots', async () => {
   prismaMock.$queryRaw.mockResolvedValue([category, { ...category, id: 'child', parentId: 'c1' }])
   render(await StorefrontShell({ children: <p>tree child</p> }))
   expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1)
})

it('does not treat a catalog branch as a leaf just because its children are menu-hidden', async () => {
   prismaMock.$queryRaw.mockResolvedValue([category, { ...category, id: 'child', parentId: 'c1' }])
   prismaMock.appSetting.findUnique.mockResolvedValue({ kind: 'Setting', isActive: true, value: JSON.stringify([{ categoryId: 'child', showInMenu: false, sortOrder: 0 }]) })
   render(await StorefrontShell({ children: <p>branch child</p> }))
   expect(prismaMock.$queryRaw).toHaveBeenCalledTimes(1)
})
