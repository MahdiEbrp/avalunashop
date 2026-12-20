import type { Prisma } from '@/generated/prisma/client'
import { createExportRoute } from '@/lib/admin/export'
import {
   USERS_LIST_SELECT,
   parseUsersQuery,
   usersListArgs,
} from '@/lib/admin/users'
import prisma from '@/lib/prisma'

export const runtime = 'nodejs'

const ROLE_LABELS: Record<string, string> = {
   owner: 'مالک',
   admin: 'مدیر',
   sales: 'فروش',
   catalog: 'کاتالوگ',
   support: 'پشتیبانی',
}
type Row = Prisma.UserGetPayload<{ select: typeof USERS_LIST_SELECT }>
function status(row: Row) {
   if (row.isBanned) return 'مسدود'
   if (row.isEmailVerified || row.isPhoneVerified) return 'فعال'
   return 'تأییدنشده'
}
export const GET = createExportRoute<ReturnType<typeof parseUsersQuery>, Row>({
   section: 'users',
   rateKey: 'users-export',
   filenameBase: 'users',
   sheetName: 'کاربران',
   sensitive: true,
   parse: parseUsersQuery,
   count: (query) => prisma.user.count({ where: usersListArgs(query).where }),
   fetch: (query, take) =>
      prisma.user.findMany({ ...usersListArgs(query), skip: 0, take }),
   columns: [
      { header: 'شناسه کاربر', value: (row) => row.id, kind: 'text' },
      { header: 'نام', value: (row) => row.name, kind: 'text' },
      { header: 'ایمیل', value: (row) => row.email, kind: 'text' },
      { header: 'شماره تماس', value: (row) => row.phone, kind: 'text' },
      {
         header: 'نوع حساب',
         value: (row) => (row.roles.length > 0 ? 'مدیر' : 'مشتری'),
      },
      { header: 'وضعیت', value: status },
      {
         header: 'تاریخ عضویت (شمسی)',
         value: (row) => row.createdAt,
         kind: 'date',
      },
      {
         header: 'تعداد سفارش‌ها',
         value: (row) => row._count.orders,
         kind: 'number',
      },
      {
         header: 'نقش‌ها',
         value: (row) =>
            row.roles
               .map((entry) => ROLE_LABELS[entry.role.id] ?? entry.role.id)
               .join('، '),
      },
   ],
})
