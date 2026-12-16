import { publishLocalCart } from '@/hooks/use-local-cart'
import { CartContextProvider, useCartContext } from '@/state/Cart'
import { UserContextProvider } from '@/state/User'
import { act, fireEvent, render, screen } from '@testing-library/react'

const auth = vi.hoisted(() => ({ authenticated: false }))
vi.mock('@/hooks/useAuthentication', () => ({ useAuthenticated: () => auth }))

function Probe({ name }: Readonly<{ name: string }>) {
   const { cart, loading, dispatchCart } = useCartContext()
   return (
      <>
         <output data-testid={name}>
            {loading ? 'loading' : JSON.stringify(cart)}
         </output>
         <button
            onClick={() => {
               dispatchCart({ items: [{ productId: 'updated', count: 3 }] })
            }}
         >
            {name}
         </button>
      </>
   )
}

function Storefront() {
   return (
      <UserContextProvider>
         <CartContextProvider>
            <CartContextProvider>
               <Probe name="header" />
            </CartContextProvider>
            <UserContextProvider>
               <CartContextProvider>
                  <Probe name="checkout" />
               </CartContextProvider>
            </UserContextProvider>
            <CartContextProvider>
               <Probe name="mobile" />
            </CartContextProvider>
         </CartContextProvider>
      </UserContextProvider>
   )
}

beforeEach(() => {
   auth.authenticated = false
   publishLocalCart({ items: [{ productId: 'guest', count: 1 }] })
})
afterEach(() => {
   vi.unstubAllGlobals()
})

it('shares guest updates across independently wrapped widgets without fetching a profile', () => {
   const fetchMock = vi.fn()
   vi.stubGlobal('fetch', fetchMock)
   render(<Storefront />)
   fireEvent.click(screen.getByRole('button', { name: 'checkout' }))
   for (const name of ['header', 'checkout', 'mobile']) {
      expect(screen.getByTestId(name)).toHaveTextContent('updated')
   }
   expect(localStorage.getItem('Cart')).toContain('updated')
   expect(fetchMock).not.toHaveBeenCalled()
})

it('fetches one profile, hides the guest cart while loading, and shares member mutations without persisting them as guest data', async () => {
   auth.authenticated = true
   let resolve!: (response: Response) => void
   const fetchMock = vi.fn(
      () =>
         new Promise<Response>((done) => {
            resolve = done
         })
   )
   vi.stubGlobal('fetch', fetchMock)
   render(<Storefront />)
   for (const name of ['header', 'checkout', 'mobile']) {
      expect(screen.getByTestId(name)).toHaveTextContent('loading')
   }
   fireEvent.click(screen.getByRole('button', { name: 'checkout' }))
   expect(localStorage.getItem('Cart')).toContain('guest')
   await act(() => {
      resolve(
         Response.json({
            id: 'u1',
            cart: { items: [{ productId: 'member', count: 2 }] },
         })
      )
      return Promise.resolve()
   })
   expect(fetchMock).toHaveBeenCalledTimes(1)
   expect(fetchMock).toHaveBeenCalledWith('/api/profile', { cache: 'no-store' })
   expect(screen.getByTestId('header')).toHaveTextContent('member')
   fireEvent.click(screen.getByRole('button', { name: 'checkout' }))
   for (const name of ['header', 'checkout', 'mobile']) {
      expect(screen.getByTestId(name)).toHaveTextContent('updated')
   }
   expect(localStorage.getItem('Cart')).toContain('guest')
   expect(localStorage.getItem('Cart')).not.toContain('updated')
})

it('initializes a standalone guest cart without requiring a separate user provider', () => {
   const fetchMock = vi.fn()
   vi.stubGlobal('fetch', fetchMock)
   render(
      <CartContextProvider>
         <Probe name="standalone" />
      </CartContextProvider>
   )
   expect(screen.getByTestId('standalone')).toHaveTextContent('guest')
   fireEvent.click(screen.getByRole('button', { name: 'standalone' }))
   expect(screen.getByTestId('standalone')).toHaveTextContent('updated')
   expect(localStorage.getItem('Cart')).toContain('updated')
   expect(fetchMock).not.toHaveBeenCalled()
})

it('loads a standalone member cart instead of treating the missing user provider as a guest session', async () => {
   auth.authenticated = true
   const fetchMock = vi.fn(() =>
      Promise.resolve(
         Response.json({
            id: 'u1',
            cart: { items: [{ productId: 'member', count: 2 }] },
         })
      )
   )
   vi.stubGlobal('fetch', fetchMock)
   render(
      <CartContextProvider>
         <Probe name="standalone" />
      </CartContextProvider>
   )
   expect(screen.getByTestId('standalone')).toHaveTextContent('loading')
   expect(await screen.findByText(/member/)).toBeInTheDocument()
   fireEvent.click(screen.getByRole('button', { name: 'standalone' }))
   expect(screen.getByTestId('standalone')).toHaveTextContent('updated')
   expect(localStorage.getItem('Cart')).toContain('guest')
   expect(localStorage.getItem('Cart')).not.toContain('updated')
   expect(fetchMock).toHaveBeenCalledTimes(1)
})
