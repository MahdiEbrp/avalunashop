import {
   listNotifications,
   markNotificationsRead,
} from '@/lib/notification-center'
import { requirePermission } from '@/lib/require-permission'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
   const admin = await requirePermission(req, 'orders', 'read')
   if (!admin) return new NextResponse('FORBIDDEN', { status: 403 })
   return listNotifications(admin.id)
}

export async function PATCH(req: Request) {
   const admin = await requirePermission(req, 'orders', 'read')
   if (!admin) return new NextResponse('FORBIDDEN', { status: 403 })
   const body = (await req.json().catch(() => ({}))) as {
      id?: unknown
      all?: unknown
   }
   return markNotificationsRead(admin.id, body)
}
