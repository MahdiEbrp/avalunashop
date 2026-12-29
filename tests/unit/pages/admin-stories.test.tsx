import { StoryForm } from '@/app/admin/(dashboard)/stories/components/story-form'
import StoriesPage from '@/app/admin/(dashboard)/stories/page'
import { render, screen } from '@testing-library/react'

import { signInAsAdmin } from '../support/admin-actor'
import { prismaMock } from '../support/db'
import { routerMock } from '../support/navigation'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)
vi.mock('next/headers', () => import('../support/headers'))
vi.mock('next/navigation', async () => {
   const nav = await import('../support/navigation')
   return {
      ...nav,
      useRouter: () => routerMock,
      useSearchParams: () => new URLSearchParams(),
   }
})

beforeEach(() => {
   signInAsAdmin()
})

describe('admin stories pages', () => {
   it('lists stories with caption, status badge and edit link', async () => {
      prismaMock.story.findMany.mockResolvedValue([
         {
            id: 's1',
            caption: 'کالکشن جدید',
            image: '/story.png',
            linkUrl: '/products',
            linkLabel: 'مشاهده',
            sortOrder: 1,
            isActive: true,
            startsAt: null,
            endsAt: null,
         },
         {
            id: 's2',
            caption: 'حراج پایان هفته',
            image: '/sale.png',
            linkUrl: null,
            linkLabel: null,
            sortOrder: 2,
            isActive: false,
            startsAt: null,
            endsAt: null,
         },
      ])

      render(await StoriesPage())

      expect(screen.getByText('کالکشن جدید')).toBeInTheDocument()
      expect(screen.getByText('در حال نمایش')).toBeInTheDocument()
      expect(screen.getByText('غیرفعال')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'استوری جدید' })).toHaveAttribute(
         'href',
         '/admin/stories/new'
      )
      expect(
         screen.getAllByRole('link', { name: 'ویرایش' })[0]
      ).toHaveAttribute('href', '/admin/stories/s1')
   })

   it('shows the empty state when no story exists', async () => {
      prismaMock.story.findMany.mockResolvedValue([])

      render(await StoriesPage())

      expect(screen.getByText('هنوز استوری ثبت نشده است')).toBeInTheDocument()
   })

   it('renders the form with a live phone-frame preview', () => {
      render(
         <StoryForm
            initialData={{
               id: 's1',
               caption: 'کالکشن جدید',
               image: '/story.png',
               linkUrl: '/products',
               linkLabel: 'مشاهدهٔ محصولات',
               sortOrder: 1,
               isActive: true,
               startsAt: null,
               endsAt: null,
            }}
         />
      )

      expect(screen.getByLabelText(/کپشن/)).toHaveValue('کالکشن جدید')
      expect(screen.getByText('پیش‌نمایش')).toBeInTheDocument()
      /* Caption overlay plus the link button inside the preview frame. */
      expect(screen.getByText('مشاهدهٔ محصولات')).toBeInTheDocument()
      expect(
         screen.getByRole('button', { name: 'ذخیره تغییرات' })
      ).toBeInTheDocument()
   })
})
