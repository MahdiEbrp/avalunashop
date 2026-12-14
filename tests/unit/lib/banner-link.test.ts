import { bannerHref } from '@/lib/banner-link'

it.each([
   ['/products?category=کیف#new', '/products?category=کیف#new'],
   [' /products?brand=Acme ', '/products?brand=Acme'],
   [
      'https://example.com/sale?q=1#offers',
      'https://example.com/sale?q=1#offers',
   ],
])('uses a configured safe destination: %s', (input, expected) => {
   expect(bannerHref(input, 'ignored')).toBe(expected)
})

it.each([
   null,
   undefined,
   '',
   ' '.repeat(3),
   'javascript:alert(1)',
   'data:text/html,bad',
   '//evil.example/path',
   String.raw`/\evil.example`,
   ['http:', '', 'example.com'].join('/'),
   'https://user:pass@example.com',
   'https://user@example.com',
   'https://',
   'https://[invalid',
   '/path\nnext',
   '/path\u0000next',
   'https://example.com/has space',
   'relative/path',
])('falls back safely for absent or unsupported destinations: %s', (input) => {
   expect(bannerHref(input)).toBe('/products')
   expect(bannerHref(input, 'کیف')).toBe(
      `/products?category=${encodeURIComponent('کیف')}`
   )
})
