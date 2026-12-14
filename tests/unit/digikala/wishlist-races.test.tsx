import { WishlistHeart } from '@/components/product/wishlist-heart'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toast } from 'react-hot-toast'

const auth = vi.hoisted(() => ({ authenticated: true }))
vi.mock('@/hooks/useAuthentication', () => ({ useAuthenticated: () => auth }))
vi.mock('next/navigation', () => import('../support/navigation'))
vi.mock('react-hot-toast', () => ({ toast: { error: vi.fn() } }))

beforeEach(() => {
   auth.authenticated = true
})
afterEach(() => vi.unstubAllGlobals())

it('allows only one in-flight toggle, even for clicks batched before disabled is rendered', async () => {
   const mutation = Promise.withResolvers<Response>()
   const fetch = vi.fn((_url: string, init?: RequestInit) =>
      init?.method ? mutation.promise : Promise.resolve(Response.json([]))
   )
   vi.stubGlobal('fetch', fetch)
   render(<WishlistHeart productId="p1" />)
   const button = screen.getByRole('button')
   await waitFor(() => expect(button).toBeEnabled())
   act(() => {
      button.click()
      button.click()
   })
   expect(fetch.mock.calls.filter(([, init]) => init?.method)).toHaveLength(1)
   expect(button).toBeDisabled()
   expect(button).toHaveAttribute('aria-busy', 'true')
   expect(button).toHaveAttribute('aria-pressed', 'true')
   await act(async () => {
      mutation.resolve(Response.json({}))
      await mutation.promise
   })
   expect(button).toBeEnabled()
   expect(button).toHaveAttribute('aria-busy', 'false')
   expect(toast.error).not.toHaveBeenCalled()
})

it.each(['http', 'network'] as const)(
   'rolls back %s failures, announces failure and permits retry',
   async (failure) => {
      const fetch = vi.fn((_url: string, init?: RequestInit) => {
         if (!init?.method)
            return Promise.resolve(Response.json([{ id: 'p1' }]))
         return failure === 'http'
            ? Promise.resolve(new Response(null, { status: 500 }))
            : Promise.reject(new Error('offline'))
      })
      vi.stubGlobal('fetch', fetch)
      render(<WishlistHeart productId="p1" />)
      const button = screen.getByRole('button')
      await waitFor(() => expect(button).toBeEnabled())
      fireEvent.click(button)
      await waitFor(() => { expect(toast.error).toHaveBeenCalledWith(
            'ذخیره تغییرات علاقه‌مندی انجام نشد؛ دوباره تلاش کنید.'
         ); }
      )
      expect(button).toHaveAttribute('aria-pressed', 'true')
      expect(button).toBeEnabled()
      expect(fetch).toHaveBeenCalledWith(
         '/api/wishlist',
         expect.objectContaining({
            method: 'DELETE',
            body: JSON.stringify({ productId: 'p1', connect: false }),
         })
      )
      fireEvent.click(button)
      await waitFor(() => { expect(toast.error).toHaveBeenCalledTimes(2); })
   }
)

it('remounts state for another product and ignores a late response for the previous product', async () => {
   const oldRead = Promise.withResolvers<Response>()
   const fetch = vi
      .fn()
      .mockReturnValueOnce(oldRead.promise)
      .mockResolvedValue(Response.json([]))
   vi.stubGlobal('fetch', fetch)
   const { rerender } = render(<WishlistHeart productId="p1" />)
   const oldSignal = fetch.mock.calls[0][1].signal as AbortSignal
   rerender(<WishlistHeart productId="p2" />)
   expect(oldSignal.aborted).toBe(true)
   await act(async () => {
      oldRead.resolve(Response.json([{ id: 'p1' }, { id: 'p2' }]))
      await oldRead.promise
   })
   await waitFor(() => expect(screen.getByRole('button')).toBeEnabled())
   expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'false')
})

it('resets the active state on logout instead of leaving another session state visible', async () => {
   vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json([{ id: 'p1' }]))
   )
   const { rerender } = render(<WishlistHeart productId="p1" />)
   await waitFor(() =>
      expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'true')
   )
   auth.authenticated = false
   rerender(<WishlistHeart productId="p1" />)
   expect(screen.getByRole('button')).toHaveAttribute('aria-pressed', 'false')
   expect(screen.getByRole('button')).toBeEnabled()
})

it('ignores rejected reads and mutations after their component is unmounted', async () => {
   const read = Promise.withResolvers<Response>()
   const fetchRead = vi.fn().mockReturnValue(read.promise)
   vi.stubGlobal('fetch', fetchRead)
   const first = render(<WishlistHeart productId="p1" />)
   first.unmount()
   await act(async () => {
      read.reject(new DOMException('Aborted', 'AbortError'))
      await read.promise.catch(() => { /* expected aborted request */ })
   })
   const mutation = Promise.withResolvers<Response>()
   const fetchMutation = vi.fn((_url: string, init?: RequestInit) =>
      init?.method ? mutation.promise : Promise.resolve(Response.json([]))
   )
   vi.stubGlobal('fetch', fetchMutation)
   const second = render(<WishlistHeart productId="p2" />)
   await waitFor(() => expect(screen.getByRole('button')).toBeEnabled())
   fireEvent.click(screen.getByRole('button'))
   const request = fetchMutation.mock.calls.find(([, init]) => init?.method)
   second.unmount()
   expect(request?.[1]?.signal?.aborted).toBe(true)
   await act(async () => {
      mutation.reject(new DOMException('Aborted', 'AbortError'))
      await mutation.promise.catch(() => { /* expected aborted request */ })
   })
   expect(toast.error).not.toHaveBeenCalled()
})
