import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'

import { prismaMock } from '../support/db'

vi.mock('@/lib/prisma', () =>
   import('../support/db').then((module) => module.prismaModule())
)

const PAGE_ID = '123e4567-e89b-42d3-a456-426614174000'
const REQUEST_HASH = 'a'.repeat(64)
const browserRequest = () =>
   new Request('https://shop.test/api/cart', {
      method: 'POST',
      headers: {
         'X-Page-Operation': PAGE_ID,
         'X-Request-Hash': REQUEST_HASH,
         'X-USER-ID': 'user-1',
         'sec-fetch-site': 'same-origin',
      },
   })

it('records a successful write and returns 409 without calling the handler again', async () => {
   const handler = vi.fn(() =>
      Promise.resolve(Response.json({ id: 'line-1' }, { status: 201 }))
   )
   const wrapped = withBrowserMutationReceipt(handler)
   prismaMock.browserMutationReceipt.create.mockResolvedValueOnce({})
   prismaMock.browserMutationReceipt.create.mockRejectedValueOnce(
      Object.assign(new Error('unique'), { code: 'P2002' })
   )
   prismaMock.browserMutationReceipt.findUnique.mockResolvedValue({
      status: 'SUCCEEDED',
   })
   const first = await wrapped(browserRequest())
   const duplicate = await wrapped(browserRequest())
   expect(first.status).toBe(201)
   expect(duplicate.status).toBe(409)
   expect(handler).toHaveBeenCalledTimes(1)
   expect(prismaMock.browserMutationReceipt.update).toHaveBeenCalledWith({
      where: { id: expect.stringMatching(/^[0-9a-f]{64}$/) },
      data: { status: 'SUCCEEDED' },
   })
})

it('blocks an in-flight duplicate, but releases failed writes for retry', async () => {
   const handler = vi.fn(() =>
      Promise.resolve(new Response('invalid', { status: 400 }))
   )
   const wrapped = withBrowserMutationReceipt(handler)
   prismaMock.browserMutationReceipt.create.mockRejectedValueOnce(
      Object.assign(new Error('unique'), { code: 'P2002' })
   )
   prismaMock.browserMutationReceipt.findUnique.mockResolvedValue({
      status: 'PENDING',
   })
   const inFlight = await wrapped(browserRequest())
   expect(inFlight.status).toBe(425)
   expect(handler).not.toHaveBeenCalled()

   const failure = await wrapped(browserRequest())
   expect(failure.status).toBe(400)
   expect(prismaMock.browserMutationReceipt.deleteMany).toHaveBeenCalledTimes(1)
   expect(prismaMock.browserMutationReceipt.update).not.toHaveBeenCalled()
})

it.each([
   ['/api/orders', { id: 'order-1' }, { orderId: 'order-1' }],
   [
      '/api/payments/tabapay',
      { paymentUrl: 'https://gateway.test/pay' },
      { paymentUrl: 'https://gateway.test/pay' },
   ],
])('stores only safe resume metadata for %s', async (path, payload, result) => {
   const handler = vi.fn(() => Promise.resolve(Response.json(payload)))
   const request = new Request(`https://shop.test${path}`, {
      method: 'POST',
      headers: {
         'X-Page-Operation': PAGE_ID,
         'X-Request-Hash': REQUEST_HASH,
         'sec-fetch-site': 'same-origin',
      },
   })
   const response = await withBrowserMutationReceipt(handler)(request)
   expect(response.status).toBe(200)
   await expect(response.json()).resolves.toEqual(payload)
   expect(prismaMock.browserMutationReceipt.update).toHaveBeenCalledWith({
      where: { id: expect.any(String) },
      data: { status: 'SUCCEEDED', result },
   })
})

it('does not mark an accepted-but-unfinished response as a success', async () => {
   const handler = vi.fn(() =>
      Promise.resolve(new Response(null, { status: 202 }))
   )
   const response = await withBrowserMutationReceipt(handler)(browserRequest())
   expect(response.status).toBe(202)
   expect(prismaMock.browserMutationReceipt.deleteMany).toHaveBeenCalledTimes(1)
})

it('does not change server-to-server calls without browser headers', async () => {
   const handler = vi.fn(() => Promise.resolve(new Response('ok')))
   const request = new Request('https://shop.test/api/cart', { method: 'POST' })
   const response = await withBrowserMutationReceipt(handler)(request)
   expect(response.status).toBe(200)
   expect(prismaMock.browserMutationReceipt.create).not.toHaveBeenCalled()
})
