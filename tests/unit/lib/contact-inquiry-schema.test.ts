import { contactInquirySchema } from '@/lib/contact-inquiry-schema'
import { describe, expect, it } from 'vitest'

describe('contact inquiry input', () => {
   const valid = {
      name: 'فروشگاه',
      email: 'hello@example.com',
      phone: '',
      subject: 'پیگیری سفارش',
      message: 'لطفاً درباره سفارش راهنمایی کنید.',
   }

   it('normalizes optional contact and whitespace', () => {
      expect(contactInquirySchema.parse(valid)).toMatchObject({
         name: 'فروشگاه',
         email: 'hello@example.com',
         phone: null,
         subject: 'پیگیری سفارش',
      })
   })

   it('requires at least one reply channel', () => {
      expect(
         contactInquirySchema.safeParse({ ...valid, email: '', phone: '' })
            .success
      ).toBe(false)
      expect(
         contactInquirySchema.safeParse({
            ...valid,
            email: '',
            phone: '+20 123 456 7890',
         }).success
      ).toBe(true)
   })

   it('rejects malformed and oversized submissions', () => {
      expect(
         contactInquirySchema.safeParse({ ...valid, email: 'invalid' }).success
      ).toBe(false)
      expect(
         contactInquirySchema.safeParse({ ...valid, message: 'short' }).success
      ).toBe(false)
      expect(
         contactInquirySchema.safeParse({ ...valid, message: 'x'.repeat(5001) })
            .success
      ).toBe(false)
   })

   it('retains the honeypot for the route to silently discard', () => {
      expect(
         contactInquirySchema.parse({ ...valid, website: 'bot website' })
            .website
      ).toBe('bot website')
   })
})
