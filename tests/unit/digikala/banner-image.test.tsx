import { BannerImage } from '@/components/home/banner-image'
import { render, screen } from '@testing-library/react'

it('offers optimized mobile artwork with one eagerly loaded high-priority fallback image', () => {
   const { container } = render(
      <BannerImage
         image="/desktop.png"
         mobileImage="/mobile.png"
         label="Campaign"
         sizes="100vw"
         eager
      />
   )
   const image = screen.getByRole('img', { name: 'Campaign' })
   expect(container.querySelectorAll('img')).toHaveLength(1)
   expect(image).toHaveAttribute('loading', 'eager')
   expect(image).toHaveAttribute('fetchpriority', 'high')
   expect(image.getAttribute('srcset')).toContain('desktop.png')
   const source = container.querySelector('source')
   expect(source).toHaveAttribute('media', '(max-width: 639px)')
   expect(source?.getAttribute('srcset')).toContain('mobile.png')
   expect(source).toHaveAttribute('sizes', '100vw')
   // No desktop-only preload should compete with the browser's picture selection.
   expect(document.querySelector('link[rel="preload"][as="image"]')).toBeNull()
})

it.each([undefined, null, '', '/desktop.png'])(
   'uses the desktop fallback without redundant art direction for %s',
   (mobileImage) => {
      const { container } = render(
         <BannerImage
            image="/desktop.png"
            mobileImage={mobileImage}
            label="Campaign"
            sizes="50vw"
         />
      )
      expect(container.querySelector('source')).toBeNull()
      const image = screen.getByRole('img', { name: 'Campaign' })
      expect(image).toHaveAttribute('loading', 'lazy')
      expect(image).toHaveAttribute('fetchpriority', 'auto')
      expect(image).toHaveAttribute('sizes', '50vw')
   }
)
