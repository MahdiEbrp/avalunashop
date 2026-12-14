import { ProfileNavigation } from './components/profile-navigation'

export default function ProfileLayout({
   children,
}: Readonly<{ children: React.ReactNode }>) {
   return (
      <div dir="rtl" className="grid items-start gap-6 lg:grid-cols-4">
         <ProfileNavigation />
         <div className="min-w-0 lg:col-span-3">{children}</div>
      </div>
   )
}
