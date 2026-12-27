import { NotificationCenter } from '@/components/notifications/notification-center'

export const dynamic = 'force-dynamic'

export default function ProfileNotificationsPage() {
   return (
      <main className="min-w-0 p-4 sm:p-6">
         <NotificationCenter endpoint="/api/notifications" />
      </main>
   )
}
