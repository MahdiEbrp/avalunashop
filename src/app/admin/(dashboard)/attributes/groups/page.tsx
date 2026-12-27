import { AdminPageHeader } from '@/components/admin/shared/page-header'
import prisma from '@/lib/prisma'
import { requireAdminPagePermission } from '@/lib/require-admin-page'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { getTranslations } from 'next-intl/server'

import { GroupManager } from './components/group-manager'

const CONTRACT_ATTRIBUTE_GROUPS = 'attribute-groups' as const

const SORT_ASCENDING = 'asc' as const

export const dynamic = 'force-dynamic'

export default async function AttributeGroupsPage() {
   await requireAdminPagePermission(CONTRACT_ATTRIBUTE_GROUPS)
   const t = await getTranslations(MESSAGE_NAMESPACE.adminAttributes)
   const groups = await prisma.attributeGroup.findMany({
      select: {
         id: true,
         name: true,
         sortOrder: true,
         _count: { select: { definitions: true } },
      },
      orderBy: [{ sortOrder: SORT_ASCENDING }, { name: SORT_ASCENDING }],
   })

   return (
      <div className="space-y-4 py-5 sm:py-6">
         <AdminPageHeader
            title={t('groupsTitle')}
            description={t('groupsDescription')}
            backHref="/admin/attributes"
            backLabel={t('backToAttributes')}
         />
         <GroupManager
            groups={groups.map((group) => ({
               id: group.id,
               name: group.name,
               sortOrder: group.sortOrder,
               count: group._count.definitions,
            }))}
         />
      </div>
   )
}
