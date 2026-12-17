import { ImageResponse } from 'next/og'

export const alt = 'آوالونا شاپ'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'

export default function OpenGraphImage() {
   return new ImageResponse(<div>AVALUNA SHOP</div>, size)
}
