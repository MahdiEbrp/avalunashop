'use client'

import { MAX_UPLOAD_FILE_BYTES, buildBlobPathname } from '@/lib/media-url'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { upload } from '@vercel/blob/client'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const PUBLIC = 'public' as const
const API_ADMIN_UPLOADS_BLOB = '/api/admin/uploads/blob' as const
const UNSUPPORTED_2 = 'UNSUPPORTED' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_upload_blob' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export type BlobUploadResult =
   { ok: true; url: string } | { ok: false; message: string }

const UNSUPPORTED = 'UNSUPPORTED_IMAGE_FORMAT'
const TOO_LARGE = 'FILE_TOO_LARGE'
const FAILED = 'UPLOAD_FAILED'
const TOKEN_MISSING = 'BLOB_CREDENTIALS_NOT_CONFIGURED'
const REPLACEMENT_FORMAT_MISMATCH = 'REPLACEMENT_FORMAT_MISMATCH'

export interface BlobReplacementTarget {
   id: string
   pathname: string
   mime: string
}

/** The route's own refusals, in the form the panel renders. */
const MESSAGES: Record<string, string> = {
   [UNSUPPORTED]: runtimeT('UNSUPPORTEDLine24'),
   [TOO_LARGE]: runtimeT('TOO_LARGELine25'),
   [TOKEN_MISSING]: runtimeT('TOKEN_MISSINGLine26'),
   [FAILED]: runtimeT('FAILEDLine27'),
   [REPLACEMENT_FORMAT_MISMATCH]: runtimeT('REPLACEMENT_FORMAT_MISMATCHLine29'),
}

export function uploadErrorMessage(message: string): string {
   return MESSAGES[message] ?? MESSAGES[FAILED]
}

/**
 * Uploads one image straight from the browser to Vercel Blob.
 *
 * The file never passes through a route handler: the server only mints a
 * short-lived token (`/api/admin/uploads/blob`), and Vercel reads the bytes.
 * That keeps the 4.5 MB request-body ceiling of a serverless function out of
 * the picture.
 */
export async function uploadImageToBlob(
   file: File,
   replace?: BlobReplacementTarget,
   onProgress?: (percentage: number) => void
): Promise<BlobUploadResult> {
   if (file.size > MAX_UPLOAD_FILE_BYTES) {
      return { ok: false, message: TOO_LARGE }
   }

   const generatedPathname = buildBlobPathname(file.name)
   if (!generatedPathname) {
      return { ok: false, message: UNSUPPORTED }
   }
   if (replace && file.type !== replace.mime) {
      return { ok: false, message: REPLACEMENT_FORMAT_MISMATCH }
   }
   const pathname = replace?.pathname ?? generatedPathname

   try {
      const formatApiAdminMediaLine77 = () => {
         const formatted =
            `/api/admin/media/${encodeURIComponent(replace?.id ?? '')}/replace` as const
         return formatted
      }
      const result = await upload(pathname, file, {
         access: PUBLIC,
         handleUploadUrl: replace
            ? formatApiAdminMediaLine77()
            : API_ADMIN_UPLOADS_BLOB,
         ...(replace
            ? { clientPayload: JSON.stringify({ assetId: replace.id }) }
            : {}),
         /* A file the browser could not type (dragged from some file
            managers) gets the name-derived type instead of an empty string. */
         contentType: file.type || undefined,
         onUploadProgress: ({ percentage }) => onProgress?.(percentage),
      })

      return { ok: true, url: result.url }
   } catch (error) {
      /* The route answers with a machine-readable message; the SDK surfaces it
         as the error text, which is where the `UNSUPPORTED_*` and `*_NOT_CONFIGURED`
         strings come from. */
      const message = error instanceof Error ? error.message : ''
      if (message.includes(TOKEN_MISSING)) {
         return { ok: false, message: TOKEN_MISSING }
      }
      if (message.includes(UNSUPPORTED_2)) {
         return { ok: false, message: UNSUPPORTED }
      }

      return { ok: false, message: FAILED }
   }
}
