'use client'

import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { ALLOWED_IMAGE_FORMATS, MAX_UPLOAD_FILE_BYTES } from '@/lib/media-url'

interface CloudinaryReplacementSignature {
   signature: string
   timestamp: number
   apiKey: string
   cloudName: string
   folder: string
   allowedFormats: string
   targetPublicId: string
}

interface CloudinaryReplacementResource {
   public_id?: unknown
   version?: unknown
   signature?: unknown
}

export interface CloudinaryReplacementAsset {
   id: string
   provider: string
   url: string
   pathname: string
   name: string
   alt: string | null
   mime: string
   bytes: number
   width: number | null
   height: number | null
   folder: string | null
   uploadedBy: string | null
   createdAt: string
   updatedAt: string
   deletedAt: string | null
}

export type CloudinaryReplacementResult =
   | { ok: true; asset: CloudinaryReplacementAsset }
   | { ok: false; message: string }

function postCloudinaryUpload(
   file: File,
   signed: CloudinaryReplacementSignature,
   onProgress: (percentage: number) => void
): Promise<CloudinaryReplacementResource> {
   const body = new FormData()
   body.append('file', file)
   body.append('api_key', signed.apiKey)
   body.append('timestamp', String(signed.timestamp))
   body.append('signature', signed.signature)
   body.append('folder', signed.folder)
   body.append(
      'public_id',
      signed.targetPublicId.slice(`${signed.folder}/`.length)
   )
   body.append('allowed_formats', signed.allowedFormats)
   body.append('overwrite', 'true')
   body.append('invalidate', 'true')

   return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest()
      request.open(
         'POST',
         `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/image/upload`
      )
      request.upload.addEventListener('progress', (event) => {
         if (event.lengthComputable && event.total > 0) {
            onProgress((event.loaded / event.total) * 100)
         }
      })
      request.addEventListener('load', () => {
         if (request.status < 200 || request.status >= 300) {
            reject(new Error('CLOUDINARY_REPLACEMENT_UPLOAD_FAILED'))
            return
         }
         try {
            resolve(
               JSON.parse(request.responseText) as CloudinaryReplacementResource
            )
         } catch {
            reject(new Error('CLOUDINARY_REPLACEMENT_UPLOAD_FAILED'))
         }
      })
      request.addEventListener('error', () => {
         reject(new Error('CLOUDINARY_REPLACEMENT_NETWORK_FAILED'))
      })
      request.send(body)
   })
}

export async function replaceCloudinaryImage(
   assetId: string,
   file: File,
   onProgress: (percentage: number) => void
): Promise<CloudinaryReplacementResult> {
   if (file.size > MAX_UPLOAD_FILE_BYTES) {
      return { ok: false, message: 'FILE_TOO_LARGE' }
   }
   const extension = file.name.split('.').at(-1)?.toLowerCase() ?? ''
   if (
      !ALLOWED_IMAGE_FORMATS.includes(
         extension as (typeof ALLOWED_IMAGE_FORMATS)[number]
      ) ||
      !file.type.startsWith('image/')
   ) {
      return { ok: false, message: 'UNSUPPORTED_IMAGE_FORMAT' }
   }

   try {
      const signResponse = await fetch(
         `/api/admin/media/${encodeURIComponent(assetId)}/replace/sign`,
         { method: 'POST', cache: FETCH_CACHE_NO_STORE }
      )
      if (!signResponse.ok)
         throw new Error('CLOUDINARY_REPLACEMENT_SIGN_FAILED')
      const signed =
         (await signResponse.json()) as CloudinaryReplacementSignature
      const uploaded = await postCloudinaryUpload(file, signed, onProgress)
      if (
         uploaded.public_id !== signed.targetPublicId ||
         typeof uploaded.version !== 'number' ||
         typeof uploaded.signature !== 'string'
      ) {
         throw new Error('INVALID_CLOUDINARY_REPLACEMENT_RESPONSE')
      }

      const completeResponse = await fetch(
         `/api/admin/media/${encodeURIComponent(assetId)}/replace/complete`,
         {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
               public_id: uploaded.public_id,
               version: uploaded.version,
               signature: uploaded.signature,
            }),
         }
      )
      if (!completeResponse.ok) {
         throw new Error('CLOUDINARY_REPLACEMENT_REGISTER_FAILED')
      }
      const result = (await completeResponse.json()) as {
         asset: CloudinaryReplacementAsset
      }
      return { ok: true, asset: result.asset }
   } catch (error) {
      const message = error instanceof Error ? error.message : ''
      return { ok: false, message: message || 'UPLOAD_FAILED' }
   }
}
