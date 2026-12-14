import { HeroSlider } from '@/components/home/hero-slider'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'

const state = vi.hoisted(() => ({
   play: vi.fn(),
   stop: vi.fn(),
   available: true,
   next: vi.fn(),
   previous: vi.fn(),
   scrollTo: vi.fn(),
}))
const api = {
   on: vi.fn(),
   off: vi.fn(),
   selectedScrollSnap: () => 0,
   scrollNext: state.next,
   scrollPrev: state.previous,
   scrollTo: state.scrollTo,
}
vi.mock('embla-carousel-react', () => ({
   default: () => [vi.fn(), state.available ? api : undefined],
}))
vi.mock('embla-carousel-autoplay', () => ({
   default: () => ({ play: state.play, stop: state.stop }),
}))

const banners = [
   { id: 'one', label: 'One', image: '/one.png', href: '/one' },
   { id: 'two', label: 'Two', image: '/two.png', href: '/two' },
]
const slider = (items = banners) => (
   <HeroSlider
      banners={items}
      ariaLabel="Hero"
      previousLabel="Previous"
      nextLabel="Next"
      pauseLabel="Pause rotation"
      playLabel="Play rotation"
   />
)
let reduced = false
let change: (() => void) | undefined
const remove = vi.fn()
beforeEach(() => {
   reduced = false
   state.available = true
   change = undefined
   vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
         get matches() {
            return reduced
         },
         addEventListener: (_event: string, listener: () => void) => {
            change = listener
         },
         removeEventListener: remove,
      }))
   )
})
afterEach(() => vi.unstubAllGlobals())

it('lets the user stop and restart rotation without hover or focus overriding the control', () => {
   const { unmount } = render(slider())
   expect(state.play).toHaveBeenCalled()
   const pause = screen.getByRole('button', { name: 'Pause rotation' })
   fireEvent.focusIn(pause)
   fireEvent.click(pause)
   expect(
      screen.getByRole('button', { name: 'Play rotation' })
   ).toBeInTheDocument()
   expect(state.stop).toHaveBeenCalled()
   fireEvent.click(screen.getByRole('button', { name: 'Play rotation' }))
   expect(
      screen.getByRole('button', { name: 'Pause rotation' })
   ).toBeInTheDocument()
   unmount()
   expect(remove).toHaveBeenCalledWith('change', expect.any(Function))
})

it.each(['hover', 'focus', 'touch'] as const)(
   'keeps rotation paused after %s until explicitly restarted',
   (interaction) => {
      render(slider())
      if (interaction === 'hover') {
         fireEvent.mouseEnter(screen.getByRole('region', { name: 'Hero' }))
         fireEvent.mouseLeave(screen.getByRole('region', { name: 'Hero' }))
      } else if (interaction === 'focus')
         fireEvent.focusIn(screen.getByRole('link', { name: 'One' }))
      else fireEvent.pointerDown(screen.getByRole('link', { name: 'One' }))
      expect(
         screen.getByRole('button', { name: 'Play rotation' })
      ).toBeInTheDocument()
   }
)

it('stops rotation for reduced motion, including live preference changes, without disabling manual navigation', () => {
   reduced = true
   render(slider())
   expect(state.play).not.toHaveBeenCalled()
   expect(
      screen.queryByRole('button', { name: /rotation/ })
   ).not.toBeInTheDocument()
   fireEvent.click(screen.getByRole('button', { name: 'Next' }))
   expect(state.next).toHaveBeenCalledWith(true)
   act(() => {
      reduced = false
      change?.()
   })
   fireEvent.click(screen.getByRole('button', { name: 'Play rotation' }))
   expect(state.play).toHaveBeenCalled()
   act(() => {
      reduced = true
      change?.()
   })
   expect(
      screen.queryByRole('button', { name: /rotation/ })
   ).not.toBeInTheDocument()
   expect(state.stop).toHaveBeenCalled()
})

it('does not rotate a single banner or crash before Embla is ready', () => {
   const { unmount } = render(slider(banners.slice(0, 1)))
   expect(state.play).not.toHaveBeenCalled()
   expect(screen.queryByRole('button')).not.toBeInTheDocument()
   unmount()
   state.available = false
   render(slider())
   fireEvent.click(screen.getByRole('button', { name: 'Next' }))
   fireEvent.click(screen.getByRole('button', { name: 'Previous' }))
   fireEvent.click(screen.getByRole('button', { name: '1 / 2' }))
})

it('renders server HTML conservatively without a rotation control', () => {
   expect(renderToString(slider())).not.toContain('Pause rotation')
})
