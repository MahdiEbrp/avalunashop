import {
   listNotifications,
   markNotificationsRead,
} from '@/lib/notification-center'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

function customerId(req: Request) {
   return req.headers.get('x-user-id')
}

export async function GET(req: Request) {
   const userId = customerId(req)
   if (!userId) return new NextResponse('UNAUTHORIZED', { status: 401 })
   return listNotifications(userId)
}

export async function PATCH(req: Request) {
   const userId = customerId(req)
   if (!userId) return new NextResponse('UNAUTHORIZED', { status: 401 })
   const body = (await req.json().catch(() => ({}))) as {
      id?: unknown
      all?: unknown
   }
   return markNotificationsRead(userId, body)
}
