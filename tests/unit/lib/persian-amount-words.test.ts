import {
   persianAmountWords,
   persianAmountWordsToman,
} from '@/lib/persian-amount-words'

describe('persianAmountWords — مبلغ به حروف', () => {
   it.each([
      [0, 'صفر'],
      [1, 'یک'],
      [9, 'نه'],
      [10, 'ده'],
      [11, 'یازده'],
      [19, 'نوزده'],
      [20, 'بیست'],
      [21, 'بیست و یک'],
      [99, 'نود و نه'],
      [100, 'یکصد'],
      [101, 'یکصد و یک'],
      [115, 'یکصد و پانزده'],
      [200, 'دویست'],
      [999, 'نهصد و نود و نه'],
      [1000, 'هزار'],
      [1001, 'هزار و یک'],
      [2000, 'دو هزار'],
      [12_000, 'دوازده هزار'],
      [100_000, 'یکصد هزار'],
      [1_000_000, 'یک میلیون'],
      [1_234_567, 'یک میلیون و دویست و سی و چهار هزار و پانصد و شصت و هفت'],
      [1_000_000_000, 'یک میلیارد'],
      [2_500_000_000, 'دو میلیارد و پانصد میلیون'],
      [1_000_000_000_000, 'یک تریلیون'],
      [
         987_654_321_000,
         'نهصد و هشتاد و هفت میلیارد و ششصد و پنجاه و چهار میلیون و سیصد و بیست و یک هزار',
      ],
   ])('%i → %s', (amount, words) => {
      expect(persianAmountWords(amount)).toBe(words)
   })

   it('skips empty groups instead of naming them', () => {
      expect(persianAmountWords(1_000_001)).toBe('یک میلیون و یک')
      expect(persianAmountWords(1_001_000)).toBe('یک میلیون و هزار')
   })

   it('appends the currency unit for the invoice line', () => {
      expect(persianAmountWordsToman(276_000)).toBe(
         'دویست و هفتاد و شش هزار تومان'
      )
      expect(persianAmountWordsToman(0)).toBe('صفر تومان')
   })

   it('refuses amounts it cannot spell exactly', () => {
      expect(() => persianAmountWords(-1)).toThrow(RangeError)
      expect(() => persianAmountWords(1.5)).toThrow(RangeError)
      expect(() => persianAmountWords(Number.NaN)).toThrow(RangeError)
   })
})
