import { requireAdminPagePermission } from '@/lib/require-admin-page'

import { ShippingForm } from '../components/shipping-form'

export default async function NewShippingPage() {
   await requireAdminPagePermission('shipping-methods')
   return <ShippingForm />
}
