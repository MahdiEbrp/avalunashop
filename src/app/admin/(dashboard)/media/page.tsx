import { hasPermission } from '@/lib/permissions'
import { adminPageActor } from '@/lib/require-admin-page'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

import { MediaLibrary } from './media-library'

const MEDIA = 'media' as const
const READ = 'read' as const
const WRITE = 'write' as const
const DELETE = 'delete' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_admin_dashboard_media_page' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const dynamic = 'force-dynamic'

export default async function MediaPage() {
   const actor = await adminPageActor()
   const roles = actor?.roles ?? []
   const canRead = hasPermission(roles, MEDIA, READ)
   if (!canRead) {
      return (
         <div role="alert" className="py-12 text-center text-destructive">
            {runtimeT('textLine16')}
         </div>
      )
   }

   return (
      <MediaLibrary
         canWrite={hasPermission(roles, MEDIA, WRITE)}
         canDelete={hasPermission(roles, MEDIA, DELETE)}
      />
   )
}
