import {
   HomeStories,
   HomeStoriesSkeleton,
} from '@/components/store/home-stories'
import { HomeStoriesSection } from '@/components/store/home-stories-section'
import type { PublicStory } from '@/lib/stories'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((m) => m.prismaModule())
)

const STORIES: PublicStory[] = [
   {
      id: 's1',
      caption: 'کالکشن جدید',
      image: '/story-1.png',
      linkUrl: '/products',
      linkLabel: 'خرید کنید',
   },
   {
      id: 's2',
      caption: 'حراج پایان هفته',
      image: '/story-2.png',
      linkUrl: null,
      linkLabel: null,
   },
   {
      id: 's3',
      caption: 'پشت صحنه',
      image: '/story-3.png',
      linkUrl: 'https://example.com/lookbook',
      linkLabel: null,
   },
]

function viewerFrame(dialog: HTMLElement): Element {
   const frame = dialog.lastElementChild
   if (!frame) throw new Error('viewer frame missing')
   return frame
}

function openStory(caption: string) {
   fireEvent.click(
      screen.getByRole('button', { name: `باز کردن استوری ${caption}` })
   )
   return screen.getByRole('dialog')
}

describe('home stories ring', () => {
   it('renders nothing when there are no live stories', () => {
      const { container } = render(<HomeStories stories={[]} />)
      expect(container).toBeEmptyDOMElement()
   })

   it('renders a labelled ring button per story with its caption', () => {
      render(<HomeStories stories={STORIES} />)
      expect(
         screen.getByRole('region', { name: 'استوری‌های فروشگاه' })
      ).toBeInTheDocument()
      for (const story of STORIES) {
         const button = screen.getByRole('button', {
            name: `باز کردن استوری ${story.caption}`,
         })
         expect(button).toHaveAttribute('data-seen', 'false')
         expect(button).toHaveTextContent(story.caption)
      }
   })

   it('dims stories already marked seen in localStorage', () => {
      globalThis.localStorage.setItem(
         'avaluna-seen-stories',
         JSON.stringify(['s2'])
      )
      render(<HomeStories stories={STORIES} />)
      expect(
         screen.getByRole('button', { name: 'باز کردن استوری حراج پایان هفته' })
      ).toHaveAttribute('data-seen', 'true')
      expect(
         screen.getByRole('button', { name: 'باز کردن استوری کالکشن جدید' })
      ).toHaveAttribute('data-seen', 'false')
   })

   it('renders the skeleton with the ring geometry while loading', () => {
      const { container } = render(<HomeStoriesSkeleton />)
      const region = screen.getByRole('region', {
         name: 'استوری‌های فروشگاه',
      })
      expect(region).toHaveAttribute('aria-busy', 'true')
      /* Eight circle placeholders plus their label bars. */
      expect(container.querySelectorAll('.animate-pulse')).toHaveLength(16)
      expect(container.querySelector('.h-16.w-16')).not.toBeNull()
   })
})

describe('home stories section (server)', () => {
   it('queries live stories in ring order and renders them', async () => {
      prismaMock.story.findMany.mockResolvedValue(STORIES)
      render(await HomeStoriesSection())
      expect(prismaMock.story.findMany).toHaveBeenCalledWith(
         expect.objectContaining({
            where: expect.objectContaining({ isActive: true }),
            orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
            take: 30,
            select: {
               id: true,
               caption: true,
               image: true,
               linkUrl: true,
               linkLabel: true,
            },
         })
      )
      expect(
         screen.getByRole('button', { name: 'باز کردن استوری کالکشن جدید' })
      ).toBeInTheDocument()
   })

   it('renders nothing when no story is live', async () => {
      prismaMock.story.findMany.mockResolvedValue([])
      expect(await HomeStoriesSection()).toBeNull()
   })
})

describe('story viewer', () => {
   it('opens as a modal dialog, focuses close, locks scroll and marks seen', () => {
      render(<HomeStories stories={STORIES} />)
      const dialog = openStory('کالکشن جدید')
      expect(dialog).toHaveAttribute('aria-modal', 'true')
      expect(dialog).toHaveAccessibleName('نمایش استوری کالکشن جدید')
      expect(screen.getByRole('button', { name: 'بستن' })).toHaveFocus()
      expect(document.body.style.overflow).toBe('hidden')
      expect(
         JSON.parse(
            globalThis.localStorage.getItem('avaluna-seen-stories') ?? 'null'
         )
      ).toEqual(['s1'])
      expect(screen.getByText('استوری 1 از 3')).toBeInTheDocument()

      fireEvent.click(screen.getByRole('button', { name: 'بستن' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(document.body.style.overflow).toBe('')
      expect(
         screen.getByRole('button', { name: 'باز کردن استوری کالکشن جدید' })
      ).toHaveAttribute('data-seen', 'true')
   })

   it('shows the CTA with its label, falling back to the view label', () => {
      render(<HomeStories stories={STORIES} />)
      openStory('کالکشن جدید')
      expect(screen.getByRole('link', { name: 'خرید کنید' })).toHaveAttribute(
         'href',
         '/products'
      )
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      /* No linkUrl: no CTA at all. */
      expect(screen.queryByRole('link')).toBeNull()
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      expect(screen.getByRole('link', { name: 'مشاهده' })).toHaveAttribute(
         'href',
         'https://example.com/lookbook'
      )
   })

   it('navigates with tap halves and RTL arrow keys, closing past the end', () => {
      render(<HomeStories stories={STORIES} />)
      openStory('حراج پایان هفته')
      fireEvent.click(screen.getByRole('button', { name: 'قبلی' }))
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری کالکشن جدید'
      )
      /* RTL: ArrowLeft is forward, ArrowRight goes back. */
      fireEvent.keyDown(document, { key: 'ArrowLeft' })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری حراج پایان هفته'
      )
      fireEvent.keyDown(document, { key: 'ArrowRight' })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری کالکشن جدید'
      )
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      expect(screen.queryByRole('dialog')).toBeNull()
   })

   it('closes on Escape and on a backdrop click', () => {
      render(<HomeStories stories={STORIES} />)
      openStory('کالکشن جدید')
      fireEvent.keyDown(document, { key: 'Escape' })
      expect(screen.queryByRole('dialog')).toBeNull()

      const dialog = openStory('کالکشن جدید')
      /* The backdrop button is aria-hidden; click it directly. */
      const backdrop = dialog.querySelector('button[aria-hidden="true"]')
      if (!backdrop) throw new Error('backdrop missing')
      fireEvent.click(backdrop)
      expect(screen.queryByRole('dialog')).toBeNull()
   })

   it('swipes between stories (right = next in RTL) without a tap after', () => {
      render(<HomeStories stories={STORIES} />)
      const dialog = openStory('کالکشن جدید')
      const frame = viewerFrame(dialog)
      fireEvent.pointerDown(frame, { clientX: 100, pointerType: 'touch' })
      fireEvent.pointerUp(frame, { clientX: 200, pointerType: 'touch' })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری حراج پایان هفته'
      )
      /* The click synthesized after the swipe must not navigate again. */
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری حراج پایان هفته'
      )
      fireEvent.pointerDown(frame, { clientX: 200, pointerType: 'touch' })
      fireEvent.pointerUp(frame, { clientX: 100, pointerType: 'touch' })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری کالکشن جدید'
      )
   })

   it('auto-advances every 5s and closes after the last story', () => {
      vi.useFakeTimers()
      render(<HomeStories stories={STORIES.slice(0, 2)} />)
      openStory('کالکشن جدید')
      act(() => {
         vi.advanceTimersByTime(4999)
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری کالکشن جدید'
      )
      act(() => {
         vi.advanceTimersByTime(100)
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری حراج پایان هفته'
      )
      act(() => {
         vi.advanceTimersByTime(5100)
      })
      expect(screen.queryByRole('dialog')).toBeNull()
   })

   it('fills the current progress segment and completes earlier ones', () => {
      vi.useFakeTimers()
      const { container } = render(<HomeStories stories={STORIES} />)
      openStory('حراج پایان هفته')
      act(() => {
         vi.advanceTimersByTime(2500)
      })
      const fills = container.ownerDocument.querySelectorAll(
         '[data-story-progress]'
      )
      expect(fills).toHaveLength(3)
      expect(
         (fills[0] as HTMLElement).style.getPropertyValue('--story-progress')
      ).toBe('100%')
      expect(
         (fills[1] as HTMLElement).style.getPropertyValue('--story-progress')
      ).toBe('50%')
      expect(
         (fills[2] as HTMLElement).style.getPropertyValue('--story-progress')
      ).toBe('0%')
   })

   it('pauses while held and resumes on release', () => {
      vi.useFakeTimers()
      render(<HomeStories stories={STORIES} />)
      const dialog = openStory('کالکشن جدید')
      const frame = viewerFrame(dialog)
      fireEvent.pointerDown(frame, { clientX: 100, pointerType: 'touch' })
      act(() => {
         vi.advanceTimersByTime(10_000)
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری کالکشن جدید'
      )
      fireEvent.pointerUp(frame, { clientX: 100, pointerType: 'touch' })
      act(() => {
         vi.advanceTimersByTime(5100)
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری حراج پایان هفته'
      )
   })

   it('pauses while the mouse hovers the frame', () => {
      vi.useFakeTimers()
      render(<HomeStories stories={STORIES} />)
      const dialog = openStory('کالکشن جدید')
      const frame = viewerFrame(dialog)
      fireEvent.pointerEnter(frame, { pointerType: 'mouse' })
      act(() => {
         vi.advanceTimersByTime(10_000)
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری کالکشن جدید'
      )
      fireEvent.pointerLeave(frame, { pointerType: 'mouse' })
      act(() => {
         vi.advanceTimersByTime(5100)
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری حراج پایان هفته'
      )
   })

   it('does not auto-advance with prefers-reduced-motion', () => {
      vi.stubGlobal(
         'matchMedia',
         (query: string) =>
            ({
               matches: true,
               media: query,
               onchange: null,
               addEventListener: vi.fn(),
               removeEventListener: vi.fn(),
               dispatchEvent: () => false,
            }) as unknown as MediaQueryList
      )
      vi.useFakeTimers()
      render(<HomeStories stories={STORIES} />)
      openStory('کالکشن جدید')
      act(() => {
         vi.advanceTimersByTime(20_000)
      })
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری کالکشن جدید'
      )
      /* Manual navigation still works. */
      fireEvent.click(screen.getByRole('button', { name: 'بعدی' }))
      expect(screen.getByRole('dialog')).toHaveAccessibleName(
         'نمایش استوری حراج پایان هفته'
      )
   })
})
