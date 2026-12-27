import { formatAddressLine } from '@/lib/format-address'

describe('formatAddressLine', () => {
   it('collapses the triple تهران of province, city and address text', () => {
      expect(
         formatAddressLine({
            province: 'تهران',
            city: 'تهران',
            address: 'تهران، خیابان ولیعصر، پلاک ۱',
         })
      ).toBe('تهران، خیابان ولیعصر، پلاک ۱')
   })

   it('keeps distinct province and city', () => {
      expect(
         formatAddressLine({
            province: 'گیلان',
            city: 'رشت',
            address: 'خیابان امام، پلاک ۲',
         })
      ).toBe('گیلان، رشت، خیابان امام، پلاک ۲')
   })

   it('drops a leading city segment and tolerates missing parts', () => {
      expect(
         formatAddressLine({
            province: null,
            city: 'مشهد',
            address: 'مشهد، احمدآباد',
         })
      ).toBe('مشهد، احمدآباد')
      expect(formatAddressLine({})).toBe('')
   })
})
