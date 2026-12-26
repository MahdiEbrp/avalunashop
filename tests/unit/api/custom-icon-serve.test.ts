import { GET } from '@/app/api/icons/[id]/route'
import { sanitizeSvg } from '@/lib/svg-sanitize'

const db = vi.hoisted(() => ({ findUnique: vi.fn() }))
vi.mock('@/lib/prisma', () => ({
   default: { customIcon: { findUnique: db.findUnique } },
}))

const CLOCK_SVG =
   '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ' +
   'stroke="#e11d48" stroke-width="2" stroke-linecap="round" ' +
   'stroke-linejoin="round"><circle cx="12" cy="12" r="10"/>' +
   '<path d="M12 6v6l4 2"/></svg>'

const serve = (id: string) =>
   GET(new Request(`http://localhost/api/icons/${id}`), {
      params: Promise.resolve({ id }),
   })

beforeEach(() => {
   vi.clearAllMocks()
})

describe('custom icon serving', () => {
   it('serves the sanitized clock icon as a valid, sandboxed SVG image', async () => {
      const { svg } = sanitizeSvg(CLOCK_SVG)
      /* Stroke presentation survives the allowlist rebuild, so the icon
         is not an invisible/blank image once it reaches the browser. */
      expect(svg).toContain('stroke="#e11d48"')
      expect(svg).toContain('<circle')
      expect(svg).toContain('<path')

      db.findUnique.mockResolvedValue({ svg })
      const response = await serve('clx1234567890abcdef')

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toContain('image/svg+xml')
      expect(response.headers.get('content-security-policy')).toContain(
         'sandbox'
      )
      expect(response.headers.get('x-content-type-options')).toBe('nosniff')
      await expect(response.text()).resolves.toBe(svg)
   })

   it('404s unknown and malformed ids without touching the database', async () => {
      db.findUnique.mockResolvedValue(null)
      const unknown = await serve('clx1234567890abcdef')
      expect(unknown.status).toBe(404)

      const malformed = await serve('../admin')
      expect(malformed.status).toBe(404)
      expect(db.findUnique).toHaveBeenCalledTimes(1)
   })
})
