import { requireAdminPagePermission } from '@/lib/require-admin-page'

import { TaxForm } from '../components/tax-form'

export default async function NewTaxPage() {
   await requireAdminPagePermission('tax-rates')
   return <TaxForm />
}
