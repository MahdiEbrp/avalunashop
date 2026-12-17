import OpenGraphImage from '@/app/opengraph-image'

it('serves the internal brand image endpoint as PNG rather than an external image service', () => {
   const response = OpenGraphImage()
   expect(response.headers.get('content-type')).toContain('image/png')
   expect(response.headers.get('content-type')).not.toContain('svg')
})
