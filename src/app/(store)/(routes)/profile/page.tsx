import { redirect } from 'next/navigation'

const ROUTE_PROFILE_EDIT_PATH = '/profile/edit' as const

export default function ProfilePage() {
   redirect(ROUTE_PROFILE_EDIT_PATH)
}
