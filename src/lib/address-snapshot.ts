import { z } from 'zod'

const snapshotSchema = z.object({
   city: z.string(),
   province: z.string(),
   address: z.string(),
   postalCode: z.string(),
   phone: z.string(),
   country: z.string(),
   capturedAt: z.string(),
})
export function readAddressSnapshot(value: unknown) {
   const parsed = snapshotSchema.safeParse(value)
   return parsed.success ? parsed.data : null
}
