import prisma from '@/lib/prisma'
import { NextResponse } from 'next/server'

/** Shared in-app notification centre reads/writes, always scoped to the caller. */
export async function listNotifications(userId: string) {
   const [items, unread] = await Promise.all([
      prisma.notification.findMany({
         where: { userId },
         orderBy: { createdAt: 'desc' },
         take: 50,
         select: {
            id: true,
            title: true,
            content: true,
            href: true,
            orderId: true,
            isRead: true,
            createdAt: true,
         },
      }),
      prisma.notification.count({ where: { userId, isRead: false } }),
   ])
   return NextResponse.json(
      { items, unread },
      { headers: { 'Cache-Control': 'private, no-store' } }
   )
}

export async function markNotificationsRead(
   userId: string,
   body: { id?: unknown; all?: unknown }
) {
   if (body.all === true) {
      await prisma.notification.updateMany({
         where: { userId, isRead: false },
         data: { isRead: true },
      })
   } else if (typeof body.id === 'string') {
      await prisma.notification.updateMany({
         where: { id: body.id, userId },
         data: { isRead: true },
      })
   }
   return listNotifications(userId)
}
