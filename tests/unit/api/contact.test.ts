import { POST } from '@/app/api/contact/route'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
   createInquiry: vi.fn(),
   consume: vi.fn(),
}))

vi.mock('@/lib/prisma', () => ({
   default: { contactInquiry: { create: mocks.createInquiry } },
}))
vi.mock('@/lib/rate-limit', () => ({
   clientIp: () => '203.0.113.7',
   consume: mocks.consume,
   limitKey: (...parts: string[]) => parts.join(':'),
   tooManyRequests: () => new Response('Too many requests', { status: 429 }),
}))

const request = (payload: unknown) =>
   new Request('https://shop.example/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
   })
const valid = {
   name: 'کاربر فروشگاه',
   email: 'user@example.com',
   phone: '',
   subject: 'پیگیری سفارش',
   message: 'برای پیگیری سفارش پیام می‌دهم.',
}

beforeEach(() => {
   vi.clearAllMocks()
   mocks.consume.mockResolvedValue({
      allowed: true,
      remaining: 4,
      retryAfterSeconds: 0,
   })
   mocks.createInquiry.mockResolvedValue({ id: 'inquiry-1' })
})

describe('POST /api/contact', () => {
   it('stores a valid inquiry and responds without exposing its record', async () => {
      const response = await POST(request(valid))
      expect(response.status).toBe(201)
      expect(await response.json()).toEqual({ ok: true })
      expect(mocks.createInquiry).toHaveBeenCalledWith({
         data: expect.objectContaining({
            name: 'کاربر فروشگاه',
            email: 'user@example.com',
            phone: null,
         }),
         select: { id: true },
      })
   })

   it('silently accepts a honeypot submission without storing it', async () => {
      const response = await POST(request({ website: 'filled by spam' }))
      expect(response.status).toBe(201)
      expect(mocks.createInquiry).not.toHaveBeenCalled()
   })

   it('rejects invalid input and rate limits callers', async () => {
      const invalidResponse = await POST(
         request({ ...valid, email: '', phone: '' })
      )
      expect(invalidResponse.status).toBe(400)
      mocks.consume.mockResolvedValueOnce({
         allowed: false,
         remaining: 0,
         retryAfterSeconds: 60,
      })
      const limitedResponse = await POST(request(valid))
      expect(limitedResponse.status).toBe(429)
      expect(mocks.createInquiry).not.toHaveBeenCalled()
   })
})
