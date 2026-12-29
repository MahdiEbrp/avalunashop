import { Logo } from '@/components/layout/logo'
import { SearchBar } from '@/components/layout/search-bar'
import {
   act,
   fireEvent,
   render,
   screen,
   waitFor,
   within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { routerMock } from '../support/navigation'

vi.mock('next/navigation', () => import('../support/navigation'))

const payload = {
   products: [{ id: 'new', title: 'New result', image: null, brand: null }],
   suggestions: ['new query'],
}

beforeEach(() => {
   routerMock.push.mockClear()
   vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(() => Promise.resolve(Response.json(payload)))
   )
})
afterEach(() => {
   vi.unstubAllGlobals()
   vi.useRealTimers()
})

it('portals mobile search out of sticky header, traps focus and restores the trigger on Escape', async () => {
   const user = userEvent.setup()
   const { container } = render(<SearchBar />)
   const trigger = screen.getByRole('button', { name: 'جستجوی محصولات' })
   await user.click(trigger)
   const dialog = screen.getByRole('dialog')
   expect(container.contains(dialog)).toBe(false)
   const input = within(dialog).getByRole('combobox')
   expect(input).toHaveFocus()
   expect(input).toHaveAttribute('aria-expanded', 'false')
   expect(input).not.toHaveAttribute('aria-controls')
   await user.tab({ shift: true })
   expect(
      within(dialog).getByRole('button', { name: 'بستن جستجو' })
   ).toHaveFocus()
   await user.tab()
   expect(input).toHaveFocus()
   await user.keyboard('{Escape}')
   expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
   expect(trigger).toHaveFocus()
})

it('renders one borderless search field without a stacked red border and ring', () => {
   render(<SearchBar />)
   const input = screen.getByRole('combobox')
   const wrapper = input.parentElement
   expect(wrapper).toHaveClass('bg-secondary', 'focus-within:bg-accent')
   expect(wrapper?.className).not.toMatch(/\bborder\b|ring|digikala/)
   expect(input).toHaveClass(
      'border-0',
      'shadow-none',
      'focus-visible:ring-0'
   )
})

it('clears from the keyboard and returns focus to the desktop input', async () => {
   const user = userEvent.setup()
   render(<SearchBar />)
   const input = screen.getByRole('combobox')
   await user.type(input, 'abc')
   const clear = screen.getByRole('button', { name: 'پاک کردن جستجو' })
   clear.focus()
   await user.keyboard('{Enter}')
   expect(input).toHaveValue('')
   expect(input).toHaveFocus()
})

it('does not expose a nonexistent active descendant or navigate to an old result after dismissal', async () => {
   const user = userEvent.setup()
   render(<SearchBar />)
   const input = screen.getByRole('combobox')
   fireEvent.keyDown(input, { key: 'ArrowDown' })
   fireEvent.keyDown(input, { key: 'ArrowUp' })
   expect(input).not.toHaveAttribute('aria-activedescendant')
   await user.type(input, 'new')
   await screen.findByRole('option', { name: 'New result' })
   await user.keyboard('{ArrowDown}')
   const option = screen.getByRole('option', { name: 'New result' })
   expect(input).toHaveAttribute('aria-activedescendant', option.id)
   await user.keyboard('{Escape}')
   expect(input).toHaveFocus()
   expect(input).not.toHaveAttribute('aria-activedescendant')
   await user.keyboard('{Enter}')
   expect(routerMock.push).toHaveBeenLastCalledWith('/products?q=new')
})

it('ignores Enter during IME composition', () => {
   render(<SearchBar />)
   const input = screen.getByRole('combobox')
   fireEvent.change(input, { target: { value: 'تهران' } })
   fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
   expect(routerMock.push).not.toHaveBeenCalled()
})

it('ignores stale successful reads even if the transport resolves after abort', async () => {
   const old = Promise.withResolvers<Response>()
   const fetch = vi
      .fn()
      .mockReturnValueOnce(old.promise)
      .mockImplementation(() => Promise.resolve(Response.json(payload)))
   vi.stubGlobal('fetch', fetch)
   render(<SearchBar />)
   const input = screen.getByRole('combobox')
   fireEvent.change(input, { target: { value: 'old' } })
   await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(1)
   })
   fireEvent.change(input, { target: { value: 'new' } })
   await screen.findByRole('option', { name: 'New result' })
   await act(async () => {
      old.resolve(
         Response.json({
            products: [{ id: 'old', title: 'Old result' }],
            suggestions: [],
         })
      )
      await old.promise
   })
   expect(
      screen.queryByRole('option', { name: 'Old result' })
   ).not.toBeInTheDocument()
   expect(
      screen.getByRole('option', { name: 'New result' })
   ).toBeInTheDocument()
})

it('ignores stale rejected reads and preserves the latest results', async () => {
   const old = Promise.withResolvers<Response>()
   const fetch = vi
      .fn()
      .mockReturnValueOnce(old.promise)
      .mockImplementation(() => Promise.resolve(Response.json(payload)))
   vi.stubGlobal('fetch', fetch)
   render(<SearchBar />)
   fireEvent.change(screen.getByRole('combobox'), { target: { value: 'old' } })
   await waitFor(() => {
      expect(fetch).toHaveBeenCalledTimes(1)
   })
   fireEvent.change(screen.getByRole('combobox'), { target: { value: 'new' } })
   await screen.findByRole('option', { name: 'New result' })
   await act(async () => {
      old.reject(new Error('late network error'))
      await old.promise.catch(() => {
         /* expected rejection */
      })
   })
   expect(
      screen.getByRole('option', { name: 'New result' })
   ).toBeInTheDocument()
})

it('activates product and show-all options through keyboard-generated clicks', async () => {
   const user = userEvent.setup()
   render(<SearchBar />)
   await user.type(screen.getByRole('combobox'), 'new')
   const option = await screen.findByRole('option', { name: 'New result' })
   fireEvent.click(option, { detail: 0 })
   expect(routerMock.push).toHaveBeenLastCalledWith('/product/new/new-result')
   fireEvent.focus(screen.getByRole('combobox'))
   fireEvent.click(screen.getByRole('option', { name: /مشاهده همه/ }), {
      detail: 0,
   })
   expect(routerMock.push).toHaveBeenLastCalledWith('/products?q=new')
})

it('closes anchored results on an outside pointer and supports actual pointer clicks without double navigation', async () => {
   const user = userEvent.setup()
   render(<SearchBar />)
   const input = screen.getByRole('combobox')
   await user.type(input, 'new')
   await screen.findByRole('option', { name: 'New result' })
   fireEvent.pointerDown(document.body)
   expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
   fireEvent.focus(input)
   await user.click(screen.getByRole('option', { name: 'New result' }))
   expect(routerMock.push).toHaveBeenCalledTimes(1)
   fireEvent.focus(input)
   await user.click(screen.getByRole('option', { name: /مشاهده همه/ }))
   expect(routerMock.push).toHaveBeenCalledTimes(2)
})

it('keeps an accessible brand name with a compact mobile wordmark', () => {
   const { container } = render(<Logo compactOnMobile />)
   expect(screen.getByRole('link')).toHaveAccessibleName()
   expect(container.querySelector('a > span:last-child')).toHaveClass(
      'hidden',
      'sm:flex'
   )
})
