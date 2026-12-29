import {
   listNotifications,
   markNotificationsRead,
} from '@/lib/notification-center'
import { forbidden, requirePermission } from '@/lib/require-permission'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
   const admin = await requirePermission(req, 'orders', 'read')
   if (!admin) return forbidden()
   return listNotifications(admin.id)
}

export async function PATCH(req: Request) {
   const admin = await requirePermission(req, 'orders', 'read')
   if (!admin) return forbidden()
   const body = (await req.json().catch(() => ({}))) as {
      id?: unknown
      all?: unknown
   }
   return markNotificationsRead(admin.id, body)
}
