import { BuyBox } from '@/components/product/buy-box'
import { ProductImageGallery } from '@/components/product/product-image-gallery'
import { ProductSectionTabs } from '@/components/product/product-section-tabs'
import { StickyMobileBuyBar } from '@/components/product/sticky-mobile-buy-bar'
import {
   VariantImageProvider,
   useVariantImage,
} from '@/components/product/variant-image-context'
import { act, fireEvent, render, screen } from '@testing-library/react'

const embla = vi.hoisted(() => ({
   selected: 0,
   scrollTo: vi.fn(),
   scrollNext: vi.fn(),
   scrollPrev: vi.fn(),
   listeners: new Map<string, () => void>(),
}))
vi.mock('embla-carousel-react', () => ({ default: () => [vi.fn(), api] }))
const api = {
   selectedScrollSnap: () => embla.selected,
   on: (name: string, fn: () => void) => {
      embla.listeners.set(name, fn)
   },
   off: (name: string) => {
      embla.listeners.delete(name)
   },
   scrollTo: (index: number, jump?: boolean) => {
      embla.scrollTo(index, jump)
      embla.selected = index
      embla.listeners.get('select')?.()
   },
   scrollNext: (jump?: boolean) => embla.scrollNext(jump),
   scrollPrev: (jump?: boolean) => embla.scrollPrev(jump),
}
vi.mock('@/state/Cart', () => ({
   CartContextProvider: ({ children }: { children: React.ReactNode }) =>
      children,
}))
vi.mock('@/hooks/use-add-to-cart', () => ({
   useAddToCart: () => ({ count: 0, fetching: false, changeCount: vi.fn() }),
}))
vi.mock('next/navigation', () => import('../support/navigation'))

beforeEach(() => {
   embla.selected = 0
   embla.listeners.clear()
})

function Picker() {
   const { setImage } = useVariantImage()
   return (
      <button
         onClick={() => {
            setImage('/third.png')
         }}
      >
         pick third
      </button>
   )
}

it('selects a variant image already present in the gallery rather than leaving the old slide visible', () => {
   render(
      <VariantImageProvider>
         <Picker />
         <ProductImageGallery
            images={['/first.png', '/second.png', '/third.png']}
            alt="Item"
            emptyLabel="empty"
         />
      </VariantImageProvider>
   )
   fireEvent.click(screen.getByRole('button', { name: 'pick third' }))
   expect(embla.scrollTo).toHaveBeenLastCalledWith(2, true)
   expect(screen.getByRole('button', { name: '۳' })).toHaveAttribute(
      'aria-pressed',
      'true'
   )
   expect(screen.getByRole('status')).toHaveTextContent('۳ از ۳')
})

it('supports RTL arrows, Home/End, roving thumbnail focus and ignores unrelated keys', () => {
   render(
      <ProductImageGallery
         images={['/one.png', '/two.png', '/three.png']}
         alt="Item"
         emptyLabel="empty"
      />
   )
   const first = screen.getByRole('button', { name: '۱' })
   expect(first).toHaveAttribute('tabindex', '0')
   fireEvent.keyDown(first, { key: 'ArrowRight' })
   const third = screen.getByRole('button', { name: '۳' })
   expect(third).toHaveFocus()
   expect(third).toHaveAttribute('tabindex', '0')
   fireEvent.keyDown(third, { key: 'ArrowLeft' })
   expect(first).toHaveFocus()
   fireEvent.keyDown(first, { key: 'End' })
   expect(third).toHaveFocus()
   fireEvent.keyDown(third, { key: 'Home' })
   expect(first).toHaveFocus()
   embla.scrollTo.mockClear()
   fireEvent.keyDown(first, { key: 'a' })
   expect(embla.scrollTo).not.toHaveBeenCalled()
})

it('clamps the counter when images shrink before carousel reinitialization', () => {
   const { rerender } = render(
      <ProductImageGallery
         images={['/one.png', '/two.png']}
         alt="Item"
         emptyLabel="empty"
      />
   )
   act(() => {
      embla.selected = 1
      embla.listeners.get('select')?.()
   })
   rerender(
      <ProductImageGallery
         images={['/one.png']}
         alt="Item"
         emptyLabel="empty"
      />
   )
   expect(screen.getByRole('status')).toHaveTextContent('۱ از ۱')
   act(() => {
      embla.selected = 0
      embla.listeners.get('reInit')?.()
   })
   expect(screen.getByRole('status')).toHaveTextContent('۱ از ۱')
})

it('requests jump navigation with reduced motion for thumbnails and lightbox buttons', () => {
   const media = vi
      .spyOn(globalThis, 'matchMedia')
      .mockReturnValue({ matches: true } as MediaQueryList)
   render(
      <ProductImageGallery
         images={['/one.png', '/two.png']}
         alt="Item"
         emptyLabel="empty"
      />
   )
   fireEvent.click(screen.getByRole('button', { name: '۲' }))
   expect(embla.scrollTo).toHaveBeenLastCalledWith(1, true)
   fireEvent.click(screen.getByRole('button', { name: 'نمایش در اندازه کامل' }))
   fireEvent.click(screen.getByRole('button', { name: 'تصویر بعدی' }))
   fireEvent.click(screen.getByRole('button', { name: 'تصویر قبلی' }))
   expect(embla.scrollNext).toHaveBeenCalledWith(true)
   expect(embla.scrollPrev).toHaveBeenCalledWith(true)
   media.mockRestore()
})

it('disables both desktop and mobile purchase actions for zero stock even if available is true', () => {
   const product = {
      id: 'p1',
      title: 'Item',
      price: 100,
      discount: 20,
      images: [],
      isAvailable: true,
      stock: 0,
   }
   render(
      <>
         <BuyBox product={product} sellerName="Test seller" />
         <StickyMobileBuyBar product={product} />
      </>
   )
   for (const button of screen.getAllByRole('button', { name: 'ناموجود' }))
      expect(button).toBeDisabled()
   expect(screen.getAllByRole('button', { name: 'ناموجود' })).toHaveLength(2)
})

it('keeps scroll-spy state across partial IntersectionObserver batches', () => {
   let callback: IntersectionObserverCallback = unusedObserverCallback
   class Observer {
      constructor(next: IntersectionObserverCallback) {
         callback = next
      }
      observe() {
         /* no real viewport in jsdom */
      }
      disconnect() {
         /* no real observer */
      }
   }
   vi.stubGlobal('IntersectionObserver', Observer)
   const { unmount } = render(
      <>
         <ProductSectionTabs
            tabs={[
               { id: 'first', label: 'First' },
               { id: 'second', label: 'Second' },
            ]}
         />
         <section id="first" />
         <section id="second" />
      </>
   )
   const first = document.querySelector('#first')
   const second = document.querySelector('#second')
   if (!first || !second) throw new Error('missing section')

   act(() => {
      callback(
         [entry(first, 20), entry(second, 100)],
         {} as IntersectionObserver
      )
   })
   act(() => {
      callback([entry(second, 80)], {} as IntersectionObserver)
   })
   expect(screen.getByRole('tab', { name: 'First' })).toHaveAttribute(
      'aria-selected',
      'true'
   )
   act(() => {
      callback([entry(first, -50, false)], {} as IntersectionObserver)
   })
   expect(screen.getByRole('tab', { name: 'Second' })).toHaveAttribute(
      'aria-selected',
      'true'
   )
   act(() => {
      callback([entry(second, -50, false)], {} as IntersectionObserver)
   })
   expect(screen.getByRole('tab', { name: 'Second' })).toHaveAttribute(
      'aria-selected',
      'true'
   )
   unmount()
   vi.unstubAllGlobals()
})

function unusedObserverCallback() {
   /* assigned on construction */
}
const entry = (target: Element, top: number, isIntersecting = true) =>
   ({
      target,
      boundingClientRect: { top },
      isIntersecting,
   }) as IntersectionObserverEntry
