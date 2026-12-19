import { rolesOf } from '@/lib/admin-scope'
import { hasPermission } from '@/lib/permissions'
import { headers } from 'next/headers'

import { MediaLibrary } from './media-library'

export const dynamic = 'force-dynamic'

export default async function MediaPage() {
   const requestHeaders = await headers()
   const userId = requestHeaders.get('x-user-id')
   const roles = userId ? await rolesOf(userId) : []
   const canRead = hasPermission(roles, 'media', 'read')
   if (!canRead) {
      return (
         <div role="alert" className="py-12 text-center text-destructive">
            به کتابخانهٔ رسانه دسترسی ندارید.
         </div>
      )
   }

   return (
      <MediaLibrary
         canWrite={hasPermission(roles, 'media', 'write')}
         canDelete={hasPermission(roles, 'media', 'delete')}
      />
   )
}
