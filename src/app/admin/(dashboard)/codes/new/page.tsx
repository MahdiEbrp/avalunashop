import { requireAdminPagePermission } from '@/lib/require-admin-page'

import { CodeForm } from '../components/code-form'

export const dynamic = 'force-dynamic'

export default async function NewCodePage() {
   await requireAdminPagePermission('codes')
   return <CodeForm />
}
