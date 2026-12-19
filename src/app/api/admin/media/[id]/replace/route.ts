/* Reuse the signed Vercel Blob token/callback handler. The handler recognizes
   this path only for an active Blob asset and binds overwrite permission to
   the selected asset's id and existing pathname. */
export { POST } from '@/app/api/admin/uploads/blob/route'
