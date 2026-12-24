'use client'

import { ALLOWED_IMAGE_FORMATS, MAX_UPLOAD_FILE_BYTES } from '@/lib/media-url'
import { FETCH_CACHE_NO_STORE } from '@/lib/runtime-contracts'

const FILE = 'file' as const
const API_KEY = 'api_key' as const
const TIMESTAMP = 'timestamp' as const
const SIGNATURE = 'signature' as const
const FOLDER = 'folder' as const
const PUBLIC_ID = 'public_id' as const
const ALLOWED_FORMATS = 'allowed_formats' as const
const OVERWRITE = 'overwrite' as const
const TRUE = 'true' as const
const INVALIDATE = 'invalidate' as const
const HTTP_POST_METHOD = 'POST' as const
const PROGRESS = 'progress' as const
const PERCENT_SCALE = 100
const LOAD = 'load' as const
const HTTP_OK_STATUS = 200
const LIMIT_300 = 300
const CLOUDINARY_REPLACEMENT_UPLOAD_FAILED_2 =
   'CLOUDINARY_REPLACEMENT_UPLOAD_FAILED' as const
const ERROR = 'error' as const
const CLOUDINARY_REPLACEMENT_NETWORK_FAILED_2 =
   'CLOUDINARY_REPLACEMENT_NETWORK_FAILED' as const
const FILE_TOO_LARGE_2 = 'FILE_TOO_LARGE' as const
const DOT_SEPARATOR = '.' as const
const IMAGE = 'image/' as const
const UNSUPPORTED_IMAGE_FORMAT_2 = 'UNSUPPORTED_IMAGE_FORMAT' as const
const CLOUDINARY_REPLACEMENT_SIGN_FAILED_2 =
   'CLOUDINARY_REPLACEMENT_SIGN_FAILED' as const
const INVALID_CLOUDINARY_REPLACEMENT_RESPONSE_2 =
   'INVALID_CLOUDINARY_REPLACEMENT_RESPONSE' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const CLOUDINARY_REPLACEMENT_REGISTER_FAILED_2 =
   'CLOUDINARY_REPLACEMENT_REGISTER_FAILED' as const
const UPLOAD_FAILED_2 = 'UPLOAD_FAILED' as const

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
   body.append(FILE, file)
   body.append(API_KEY, signed.apiKey)
   body.append(TIMESTAMP, String(signed.timestamp))
   body.append(SIGNATURE, signed.signature)
   body.append(FOLDER, signed.folder)
   const formatSignedFolder = () => {
      const formatted = `${signed.folder}/` as const
      return formatted
   }
   body.append(
      PUBLIC_ID,
      signed.targetPublicId.slice(formatSignedFolder().length)
   )
   body.append(ALLOWED_FORMATS, signed.allowedFormats)
   body.append(OVERWRITE, TRUE)
   body.append(INVALIDATE, TRUE)

   return new Promise((resolve, reject) => {
      const request = new XMLHttpRequest()
      const formatHttpsApiCloudinaryComV1_1EncodeUricomponen =
         `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/image/upload` as const
      request.open(
         HTTP_POST_METHOD,
         formatHttpsApiCloudinaryComV1_1EncodeUricomponen
      )
      request.upload.addEventListener(PROGRESS, (event) => {
         if (event.lengthComputable && event.total > 0) {
            onProgress((event.loaded / event.total) * PERCENT_SCALE)
         }
      })
      request.addEventListener(LOAD, () => {
         if (request.status < HTTP_OK_STATUS || request.status >= LIMIT_300) {
            reject(new Error(CLOUDINARY_REPLACEMENT_UPLOAD_FAILED_2))
            return
         }
         try {
            resolve(
               JSON.parse(request.responseText) as CloudinaryReplacementResource
            )
         } catch {
            reject(new Error(CLOUDINARY_REPLACEMENT_UPLOAD_FAILED_2))
         }
      })
      request.addEventListener(ERROR, () => {
         reject(new Error(CLOUDINARY_REPLACEMENT_NETWORK_FAILED_2))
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
      return { ok: false, message: FILE_TOO_LARGE_2 }
   }
   const extension = file.name.split(DOT_SEPARATOR).at(-1)?.toLowerCase() ?? ''
   if (
      !ALLOWED_IMAGE_FORMATS.includes(
         extension as (typeof ALLOWED_IMAGE_FORMATS)[number]
      ) ||
      !file.type.startsWith(IMAGE)
   ) {
      return { ok: false, message: UNSUPPORTED_IMAGE_FORMAT_2 }
   }

   try {
      const formatApiAdminMediaEncodeUricomponentAssetIdRep = () => {
         const formatted =
            `/api/admin/media/${encodeURIComponent(assetId)}/replace/sign` as const
         return formatted
      }
      const signResponse = await fetch(
         formatApiAdminMediaEncodeUricomponentAssetIdRep(),
         { method: HTTP_POST_METHOD, cache: FETCH_CACHE_NO_STORE }
      )
      if (!signResponse.ok)
         throw new Error(CLOUDINARY_REPLACEMENT_SIGN_FAILED_2)
      const signed =
         (await signResponse.json()) as CloudinaryReplacementSignature
      const uploaded = await postCloudinaryUpload(file, signed, onProgress)
      if (
         uploaded.public_id !== signed.targetPublicId ||
         typeof uploaded.version !== 'number' ||
         typeof uploaded.signature !== 'string'
      ) {
         throw new Error(INVALID_CLOUDINARY_REPLACEMENT_RESPONSE_2)
      }

      const formatApiAdminMediaEncodeUricomponentAssetIdRep_2 = () => {
         const formatted =
            `/api/admin/media/${encodeURIComponent(assetId)}/replace/complete` as const
         return formatted
      }
      const completeResponse = await fetch(
         formatApiAdminMediaEncodeUricomponentAssetIdRep_2(),
         {
            method: HTTP_POST_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({
               public_id: uploaded.public_id,
               version: uploaded.version,
               signature: uploaded.signature,
            }),
         }
      )
      if (!completeResponse.ok) {
         throw new Error(CLOUDINARY_REPLACEMENT_REGISTER_FAILED_2)
      }
      const result = (await completeResponse.json()) as {
         asset: CloudinaryReplacementAsset
      }
      return { ok: true, asset: result.asset }
   } catch (error) {
      const message = error instanceof Error ? error.message : ''
      return { ok: false, message: message || UPLOAD_FAILED_2 }
   }
}
