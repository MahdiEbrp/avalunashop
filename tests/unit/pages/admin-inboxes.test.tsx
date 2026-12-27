import ContactInquiriesPage from '@/app/admin/(dashboard)/contact-inquiries/page'
import MediaPage from '@/app/admin/(dashboard)/media/page'
import { render, screen } from '@testing-library/react'

import { prismaMock } from '../support/db'
import { setHeaders } from '../support/headers'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next-intl/server', () => ({
   getTranslations: () => Promise.resolve((key: string) => key),
}))
vi.mock('next/navigation', () => ({
   notFound: () => {
      throw new Error('NOT_FOUND')
   },
}))
vi.mock('@/app/admin/(dashboard)/media/media-library', () => ({
   MediaLibrary: ({
      canWrite,
      canDelete,
   }: {
      canWrite: boolean
      canDelete: boolean
   }) => (
      <p>
         media permissions: {String(canWrite)} / {String(canDelete)}
      </p>
   ),
}))

const row = {
   id: 'inquiry-1',
   subject: 'سؤال سفارش',
   name: 'مشتری',
   message: 'لطفاً تماس بگیرید',
   email: 'customer@example.test',
   phone: '09123456789',
   status: 'OPEN',
   createdAt: new Date('2026-01-01T12:00:00.000Z'),
}

const actorWith = (roleId: string) => ({
   id: 'owner-1',
   isActive: true,
   isBanned: false,
   roles: [{ roleId }],
})

beforeEach(() => {
   setHeaders({ 'x-user-id': 'owner-1', 'x-user-role': 'admin' })
   prismaMock.user.findUnique.mockResolvedValue(actorWith('owner'))
})

describe('administrative inbox pages', () => {
   it('refuses anonymous contact inbox and media access', async () => {
      setHeaders()
      await expect(ContactInquiriesPage({})).rejects.toThrow('NOT_FOUND')
      render(await MediaPage())
      expect(screen.getByRole('alert')).toHaveTextContent('دسترسی ندارید')
   })

   it('shows an empty inbox, then pages through messages with contact links', async () => {
      prismaMock.contactInquiry.count.mockResolvedValueOnce(0)
      render(
         await ContactInquiriesPage({
            searchParams: Promise.resolve({ page: 'bad' }),
         })
      )
      expect(screen.getByText('empty')).toBeInTheDocument()

      prismaMock.contactInquiry.count.mockResolvedValue(60)
      prismaMock.contactInquiry.findMany.mockResolvedValue([row])
      render(
         await ContactInquiriesPage({
            searchParams: Promise.resolve({ page: '2' }),
         })
      )
      expect(screen.getByText(row.subject)).toBeInTheDocument()
      expect(screen.getByRole('link', { name: row.email })).toHaveAttribute(
         'href',
         `mailto:${row.email}`
      )
      expect(screen.getByRole('link', { name: row.phone })).toHaveAttribute(
         'href',
         `tel:${row.phone}`
      )
      expect(prismaMock.contactInquiry.findMany).toHaveBeenCalledWith(
         expect.objectContaining({ skip: 25, take: 25 })
      )
      expect(screen.getByRole('link', { name: 'next' })).toHaveAttribute(
         'href',
         '/admin/contact-inquiries?page=3'
      )
   })

   it('passes media permissions only to a user entitled to see the library', async () => {
      render(await MediaPage())
      expect(
         screen.getByText('media permissions: true / true')
      ).toBeInTheDocument()
      prismaMock.user.findUnique.mockResolvedValue(actorWith('catalog'))
      render(await MediaPage())
      expect(
         screen.getByText('media permissions: true / false')
      ).toBeInTheDocument()
   })
})
