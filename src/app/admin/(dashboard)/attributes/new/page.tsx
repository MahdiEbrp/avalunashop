import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { AttributeForm } from '../components/attribute-form'

const CONTRACT_ATTRIBUTES = 'attributes' as const

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function NewAttributePage() {
   await requireAdminPagePermission(CONTRACT_ATTRIBUTES)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminAttributes)
   const groups = await prisma.attributeGroup.findMany({
      select: { id: true, name: true },
      orderBy: [{ sortOrder: SORT_ASCENDING }, { name: SORT_ASCENDING }],
   })

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('createTitle')}
            description={t('createDesc')}
            backHref="/admin/attributes"
            backLabel={t('backToAttributes')}
         />
         <AttributeForm initialData={null} groups={groups} />
      </div>
   )
}
