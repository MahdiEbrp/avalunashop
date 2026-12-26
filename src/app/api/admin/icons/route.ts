import {
   createCustomIcon,
   deleteCustomIcon,
   listCustomIcons,
} from '@/lib/custom-icons'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { MAX_SVG_BYTES, SvgSanitizeError } from '@/lib/svg-sanitize'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const uploadSchema = z
   .object({
      name: z.string().trim().min(1).max(80),
      svg: z.string().min(1).max(MAX_SVG_BYTES),
   })
   .strict()

/** Custom icons for the icon browser; same gate as the media library. */
export async function GET(request: Request) {
   const actor = await requirePermission(request, 'media', 'read')
   if (!actor) return forbidden()
   try {
      return NextResponse.json(
         { icons: await listCustomIcons() },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error('[ADMIN_ICONS_GET]', error)
      return NextResponse.json(
         { message: 'ICON_LIBRARY_UNAVAILABLE' },
         { status: 500 }
      )
   }
}

/**
 * Upload a custom SVG icon. The bytes are sanitized server-side by
 * allowlist rebuild (`svg-sanitize.ts`); nothing the client sends is
 * stored verbatim.
 */
export async function POST(request: Request) {
   const actor = await requirePermission(request, 'media', 'write')
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey('admin-icon-upload', clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   let body: unknown
   try {
      body = await request.json()
   } catch {
      return NextResponse.json({ message: 'INVALID_BODY' }, { status: 400 })
   }
   const parsed = uploadSchema.safeParse(body)
   if (!parsed.success) {
      return NextResponse.json(
         { message: 'INVALID_ICON_UPLOAD' },
         { status: 400 }
      )
   }

   try {
      const icon = await createCustomIcon({
         name: parsed.data.name,
         svg: parsed.data.svg,
         actorId: actor.id,
      })
      return NextResponse.json(
         { icon },
         { status: 201, headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      if (error instanceof SvgSanitizeError) {
         return NextResponse.json(
            { message: 'INVALID_SVG', code: error.code },
            { status: 422 }
         )
      }
      console.error('[ADMIN_ICONS_POST]', error)
      return NextResponse.json(
         { message: 'ICON_UPLOAD_FAILED' },
         { status: 500 }
      )
   }
}

export async function DELETE(request: Request) {
   const actor = await requirePermission(request, 'media', 'delete')
   if (!actor) return forbidden()
   const id = new URL(request.url).searchParams.get('id') ?? ''
   if (!/^[a-z0-9]{8,64}$/i.test(id)) {
      return NextResponse.json({ message: 'INVALID_ICON_ID' }, { status: 400 })
   }
   try {
      const deleted = await deleteCustomIcon(id, actor.id)
      if (!deleted) {
         return NextResponse.json(
            { message: 'ICON_NOT_FOUND' },
            { status: 404 }
         )
      }
      return NextResponse.json(
         { deleted: true },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error('[ADMIN_ICONS_DELETE]', error)
      return NextResponse.json(
         { message: 'ICON_DELETE_FAILED' },
         { status: 500 }
      )
   }
}
