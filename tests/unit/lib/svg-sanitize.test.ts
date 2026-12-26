import { SvgSanitizeError, sanitizeSvg } from '@/lib/svg-sanitize'

const wrap = (inner: string, attrs = 'viewBox="0 0 24 24"') =>
   `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}>${inner}</svg>`

describe('sanitizeSvg', () => {
   it('keeps a plain lucide-style icon and normalizes the root', () => {
      const { svg, viewBox } = sanitizeSvg(
         wrap(
            '<path d="M12 21s-8-5.5-8-11a5 5 0 0 1 8-4 5 5 0 0 1 8 4c0 5.5-8 11-8 11Z" fill="none" stroke="currentColor" stroke-width="2"/>'
         )
      )
      expect(viewBox).toBe('0 0 24 24')
      expect(svg).toContain('xmlns="http://www.w3.org/2000/svg"')
      expect(svg).toContain('stroke="currentColor"')
   })

   it('strips script, event handlers, and javascript: hrefs', () => {
      const { svg } = sanitizeSvg(
         wrap(
            `<script>alert(1)</script><path d="M0 0h24v24H0z" onclick="alert(1)" onload="alert(2)"/><a href="javascript:alert(1)"><circle cx="12" cy="12" r="4"/></a>`
         )
      )
      expect(svg).not.toContain('script')
      expect(svg).not.toContain('onclick')
      expect(svg).not.toContain('onload')
      expect(svg).not.toContain('javascript:')
      /* The link wrapper and its children are dropped wholesale. */
      expect(svg).not.toContain('<a')
   })

   it('drops foreignObject, image, use, style, and animation', () => {
      const { svg } = sanitizeSvg(
         wrap(
            `<foreignObject><body xmlns="http://www.w3.org/1999/xhtml">x</body></foreignObject>` +
               `<image href="https://evil.example/x.png"/><use href="https://evil.example/x.svg#y"/>` +
               `<style>@import 'https://evil.example/x.css';</style>` +
               `<rect width="24" height="24"><animate attributeName="x" values="0;24"/></rect>`
         )
      )
      expect(svg).not.toContain('foreignObject')
      expect(svg).not.toContain('evil.example')
      expect(svg).not.toContain('<image')
      expect(svg).not.toContain('<use')
      expect(svg).not.toContain('<style')
      expect(svg).not.toContain('animate')
      expect(svg).toContain('<rect')
   })

   it('rejects external url() paint servers but keeps internal gradients', () => {
      const { svg } = sanitizeSvg(
         wrap(
            `<defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs>` +
               `<rect width="24" height="24" fill="url(#g)"/>` +
               `<circle cx="4" cy="4" r="2" fill="url(https://evil.example/p)"/>`
         )
      )
      expect(svg).toContain('fill="url(#g)"')
      expect(svg).not.toContain('evil.example')
   })

   it('rejects DOCTYPE/entity expansion and CDATA', () => {
      expect(() =>
         sanitizeSvg(
            `<!DOCTYPE svg [<!ENTITY x "boom">]>${wrap('<path d="M0 0h1v1H0z"/>')}`
         )
      ).toThrow(SvgSanitizeError)
      expect(() =>
         sanitizeSvg(
            wrap('<![CDATA[<script>alert(1)</script>]]><path d="M0 0h1v1H0z"/>')
         )
      ).toThrow(SvgSanitizeError)
   })

   it('rejects non-SVG roots, empty, shapeless, and oversized input', () => {
      expect(() => sanitizeSvg('<html><body>x</body></html>')).toThrow(
         SvgSanitizeError
      )
      expect(() => sanitizeSvg('')).toThrow(SvgSanitizeError)
      expect(() => sanitizeSvg(wrap('<title>only</title>'))).toThrow(
         SvgSanitizeError
      )
      expect(() =>
         sanitizeSvg(wrap(`<path d="${'M0 0 '.repeat(20_000)}"/>`))
      ).toThrow(SvgSanitizeError)
   })

   it('escapes attribute and title text on rebuild', () => {
      const { svg } = sanitizeSvg(
         wrap('<title>a &lt; b &amp; c</title><path d="M0 0h1v1H0z"/>')
      )
      expect(svg).toContain('<title>a &lt; b &amp; c</title>')
   })

   it('derives a viewBox from width/height when missing', () => {
      const { svg, viewBox } = sanitizeSvg(
         '<svg width="32" height="16"><rect width="32" height="16"/></svg>'
      )
      expect(viewBox).toBe('0 0 32 16')
      expect(svg).toContain(
         '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 16">'
      )
   })
})
