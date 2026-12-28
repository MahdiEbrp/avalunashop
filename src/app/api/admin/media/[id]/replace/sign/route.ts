import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { signCloudinaryUpload } from '@/lib/cloudinary'
import { UPLOAD_FOLDER } from '@/lib/media-url'
import prisma from '@/lib/prisma'
import {
   ADMIN_WRITE_POLICY,
   clientIp,
   consume,
   limitKey,
   tooManyRequests,
} from '@/lib/rate-limit'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'

const ROUTE_PUNCTUATION_PATH = '/' as const
const PARENT_PATH_MARKER = '..' as const
const CONTRACT_MEDIA = 'media' as const
const WRITE_ACCESS = 'write' as const
const CONTRACT_ADMIN_MEDIA_REPLACE_SIGN = 'admin-media-replace-sign' as const
const CONTRACT_CLOUDINARY = 'Cloudinary' as const
const CODE_MEDIA_NOT_FOUND = 'MEDIA_NOT_FOUND' as const
const CONTRACT_IMAGE = 'image/' as const
const CODE_MEDIA_REPLACEMENT_UNSUPPORTED =
   'MEDIA_REPLACEMENT_UNSUPPORTED' as const
const CODE_UNSAFE_MEDIA_REFERENCE = 'UNSAFE_MEDIA_REFERENCE' as const
const TRUE_ARIA_VALUE = 'true' as const
const CODE_ADMIN_MEDIA_REPLACE_SIGN = '[ADMIN_MEDIA_REPLACE_SIGN]' as const
const CODE_MEDIA_REPLACEMENT_SIGN_FAILED =
   'MEDIA_REPLACEMENT_SIGN_FAILED' as const

interface RouteContext {
   params: Promise<{ id: string }>
}

function relativePublicId(pathname: string): string | null {
   const prefix = `${UPLOAD_FOLDER}/`
   if (!pathname.startsWith(prefix)) return null
   const relative = pathname.slice(prefix.length)
   const segments = relative.split(ROUTE_PUNCTUATION_PATH)
   if (
      !relative ||
      segments.some(
         (segment) =>
            !segment ||
            segment.includes(PARENT_PATH_MARKER) ||
            !/^[a-z0-9_.-]+$/i.test(segment)
      )
   ) {
      return null
   }
   return relative
}

async function POSTImpl(request: Request, context: RouteContext) {
   const actor = await requirePermission(request, CONTRACT_MEDIA, WRITE_ACCESS)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey(CONTRACT_ADMIN_MEDIA_REPLACE_SIGN, clientIp(request), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   const { id } = await context.params
   try {
      const asset = await prisma.mediaAsset.findFirst({
         where: { id, provider: CONTRACT_CLOUDINARY, deletedAt: null },
         select: { id: true, pathname: true, mime: true },
      })
      if (!asset) {
         return NextResponse.json(
            { message: CODE_MEDIA_NOT_FOUND },
            { status: 404 }
         )
      }
      if (!asset.mime.startsWith(CONTRACT_IMAGE)) {
         return NextResponse.json(
            { message: CODE_MEDIA_REPLACEMENT_UNSUPPORTED },
            { status: 400 }
         )
      }
      const publicId = relativePublicId(asset.pathname)
      if (!publicId) {
         return NextResponse.json(
            { message: CODE_UNSAFE_MEDIA_REFERENCE },
            { status: 400 }
         )
      }

      /* The one caller allowed to sign an overwrite: the public id comes
         from the asset row looked up above, never from the request. */
      const signed = signCloudinaryUpload(
         {
            public_id: publicId,
            overwrite: TRUE_ARIA_VALUE,
            invalidate: TRUE_ARIA_VALUE,
         },
         undefined,
         { scopedOverwrite: true }
      )
      return NextResponse.json(
         { ...signed, targetPublicId: asset.pathname },
         { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
      )
   } catch (error) {
      console.error(CODE_ADMIN_MEDIA_REPLACE_SIGN, error)
      return NextResponse.json(
         { message: CODE_MEDIA_REPLACEMENT_SIGN_FAILED },
         { status: 503 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
