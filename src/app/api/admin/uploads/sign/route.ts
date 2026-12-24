import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { signCloudinaryUpload } from '@/lib/cloudinary'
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
import { ZodError, z } from 'zod'

const CONTRACT_MEDIA = 'media' as const
const WRITE_ACCESS = 'write' as const
const CONTRACT_ADMIN_UPLOAD_SIGN = 'admin-upload-sign' as const
const CODE_INVALID_UPLOAD_SIGN_REQUEST = 'INVALID_UPLOAD_SIGN_REQUEST' as const
const CODE_CLOUDINARY_CREDENTIALS_NOT_CONFIGURED =
   'CLOUDINARY_CREDENTIALS_NOT_CONFIGURED' as const
const CODE_ADMIN_UPLOADS_SIGN_POST = '[ADMIN_UPLOADS_SIGN_POST]' as const
const CODE_UPLOAD_SIGN_FAILED = 'UPLOAD_SIGN_FAILED' as const

const signRequestSchema = z.object({
   paramsToSign: z
      .record(z.string(), z.union([z.string(), z.number(), z.undefined()]))
      .optional(),
})

async function POSTImpl(req: Request) {
   const actor = await requirePermission(req, CONTRACT_MEDIA, WRITE_ACCESS)
   if (!actor) return forbidden()

   const verdict = await consume(
      limitKey(CONTRACT_ADMIN_UPLOAD_SIGN, clientIp(req), actor.id),
      ADMIN_WRITE_POLICY
   )
   if (!verdict.allowed) return tooManyRequests(verdict.retryAfterSeconds)

   try {
      const body = signRequestSchema.parse(await req.json())
      const signed = signCloudinaryUpload(body.paramsToSign)

      return NextResponse.json(signed, {
         status: 200,
         headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE },
      })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return NextResponse.json(
            { message: CODE_INVALID_UPLOAD_SIGN_REQUEST },
            { status: 400 }
         )
      }
      if (
         error instanceof Error &&
         error.message === CODE_CLOUDINARY_CREDENTIALS_NOT_CONFIGURED
      ) {
         return NextResponse.json(
            { message: CODE_CLOUDINARY_CREDENTIALS_NOT_CONFIGURED },
            { status: 503 }
         )
      }
      console.error(CODE_ADMIN_UPLOADS_SIGN_POST, error)
      return NextResponse.json(
         { message: CODE_UPLOAD_SIGN_FAILED },
         { status: 500 }
      )
   }
}

export const POST = withBrowserMutationReceipt(POSTImpl)
