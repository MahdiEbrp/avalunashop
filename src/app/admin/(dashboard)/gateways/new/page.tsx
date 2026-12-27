import { requireAdminPagePermission } from '@/lib/require-admin-page'

import { GatewayForm } from '../components/gateway-form'

export default async function NewGatewayPage() {
   await requireAdminPagePermission('payment-providers')
   return <GatewayForm />
}
