import { useAuthPolicy } from '@/hooks/use-auth-policy'
import { renderHook, waitFor } from '@testing-library/react'

const policy = {
   loginEnabled: false,
   emailLoginEnabled: true,
   phoneLoginEnabled: false,
   authBlockedMessage: 'بسته',
}
it('loads policy and aborts on unmount', async () => {
   const fetchMock = vi.fn(() => Promise.resolve(Response.json(policy)))
   vi.stubGlobal('fetch', fetchMock)
   const { result, unmount } = renderHook(() => useAuthPolicy())
   expect(result.current.policy).toBeNull()
   await waitFor(() => {
      expect(result.current.policy).toEqual(policy)
   })
   const signal = (
      fetchMock.mock.calls[0] as unknown as [string, RequestInit]
   )[1].signal
   unmount()
   expect(signal?.aborted).toBe(true)
})
it.each([false, true])(
   'fails closed when policy request fails (network=%s)',
   async (network) => {
      vi.stubGlobal(
         'fetch',
         vi.fn(() =>
            network
               ? Promise.reject(new Error('offline'))
               : Promise.resolve(new Response('', { status: 500 }))
         )
      )
      const { result } = renderHook(() => useAuthPolicy())
      await waitFor(() => {
         expect(result.current.policyFailed).toBe(true)
      })
      expect(result.current.policy).toBeNull()
   }
)
it('does not set failure after an aborted request', async () => {
   let rejectRequest: (error: Error) => void = (error: Error) => {
      throw error
   }
   vi.stubGlobal(
      'fetch',
      vi.fn(
         () =>
            new Promise((_resolve, reject) => {
               rejectRequest = reject
            })
      )
   )
   const { result, unmount } = renderHook(() => useAuthPolicy())
   unmount()
   rejectRequest(new Error('aborted'))
   await Promise.resolve()
   expect(result.current.policyFailed).toBe(false)
})
