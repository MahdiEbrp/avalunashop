import prisma from '@/lib/prisma'

/**
 * Serve a sanitized custom icon. Defense in depth: the bytes were rebuilt
 * from an allowlist at upload, and are still served with a sandbox CSP,
 * `nosniff`, and rendered through `<img>` — three independent reasons a
 * hostile SVG cannot execute in the shop's origin.
 */
export async function GET(
   _request: Request,
   { params }: { params: Promise<{ id: string }> }
) {
   const { id } = await params
   if (!/^[a-z0-9]{8,64}$/i.test(id)) {
      return new Response(null, { status: 404 })
   }
   const icon = await prisma.customIcon
      .findUnique({ where: { id }, select: { svg: true } })
      .catch(() => null)
   if (!icon) return new Response(null, { status: 404 })
   return new Response(icon.svg, {
      headers: {
         'Content-Type': 'image/svg+xml; charset=utf-8',
         'Content-Security-Policy': "default-src 'none'; sandbox",
         'X-Content-Type-Options': 'nosniff',
         'Cache-Control': 'public, max-age=31536000, immutable',
      },
   })
}
