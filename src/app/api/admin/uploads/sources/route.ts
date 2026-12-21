import { readSecret } from '@/lib/app-secrets'
import { isCloudinaryUploadConfigured } from '@/lib/media-url'
import { forbidden, requirePermission } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'

const CONTRACT_MEDIA = 'media' as const
const WRITE_ACCESS = 'write' as const
const CONTRACT_BLOB_READ_WRITE_TOKEN = 'blob-read-write-token' as const

/**
 * Which upload destinations this deployment actually has.
 *
 * The panel used to decide this by reading `process.env` inside a client
 * component, where Next.js strips every variable without a `NEXT_PUBLIC_`
 * prefix. `BLOB_READ_WRITE_TOKEN` is a server secret and was therefore always
 * undefined in the browser, so a project with a connected Blob store still
 * showed "آپلود تصویر غیرفعال است" unless an operator also set a second,
 * public copy of the switch. Asking the server keeps the token where it
 * belongs and makes the answer the truth about what the server can do.
 *
 * `no-store`: the answer changes only on redeploy, and caching it in a
 * service worker would outlive a token rotation.
 */
export async function GET(req: Request) {
   if (!(await requirePermission(req, CONTRACT_MEDIA, WRITE_ACCESS)))
      return forbidden()
   const blobToken =
      (await readSecret(CONTRACT_BLOB_READ_WRITE_TOKEN)) ??
      process.env.BLOB_READ_WRITE_TOKEN?.trim()

   return NextResponse.json(
      {
         blob: Boolean(blobToken),
         cloudinary: isCloudinaryUploadConfigured(),
      },
      { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
   )
}
