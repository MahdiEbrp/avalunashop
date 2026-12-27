import { NotificationCenter } from '@/components/notifications/notification-center'
import { requireAdminPagePermission } from '@/lib/require-admin-page'

export const dynamic = 'force-dynamic'

export default async function AdminOrderNotificationsPage() {
   await requireAdminPagePermission('orders', 'read')
   return (
      <main className="min-w-0 p-4 sm:p-6">
         <NotificationCenter endpoint="/api/admin/order-notifications" />
      </main>
   )
}
