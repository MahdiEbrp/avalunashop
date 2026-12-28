import type { Prisma } from '@/generated/prisma/client'
import { createExportRoute } from '@/lib/admin/export'
import {
   USERS_LIST_SELECT,
   parseUsersQuery,
   scopedUsersWhere,
   usersListArgs,
} from '@/lib/admin/users'
import prisma from '@/lib/prisma'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const USERS = 'users' as const
const USERS_EXPORT = 'users-export' as const
const TEXT = 'text' as const
const DATE = 'date' as const
const NUMBER = 'number' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.app_api_admin_users_export_route' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

export const runtime = 'nodejs'

const ROLE_LABELS: Record<string, string> = {
   owner: runtimeT('ownerLine13'),
   admin: runtimeT('adminLine14'),
   sales: runtimeT('salesLine15'),
   catalog: runtimeT('catalogLine16'),
   support: runtimeT('supportLine17'),
}
type Row = Prisma.UserGetPayload<{ select: typeof USERS_LIST_SELECT }>
function status(row: Row) {
   if (row.isBanned) return runtimeT('messageLine21')
   if (row.isEmailVerified || row.isPhoneVerified)
      return runtimeT('messageLine22')
   return runtimeT('messageLine23')
}
export const GET = createExportRoute<ReturnType<typeof parseUsersQuery>, Row>({
   section: USERS,
   rateKey: USERS_EXPORT,
   filenameBase: USERS,
   sheetName: runtimeT('sheetNameLine29'),
   sensitive: true,
   parse: parseUsersQuery,
   /* Same seller boundary as the users list: a seller must not export the
      owner/admin/seller accounts the list hides from them. */
   count: (query, actor) =>
      prisma.user.count({
         where: scopedUsersWhere(usersListArgs(query).where, actor),
      }),
   fetch: (query, take, actor) =>
      prisma.user.findMany({
         ...usersListArgs(query),
         where: scopedUsersWhere(usersListArgs(query).where, actor),
         skip: 0,
         take,
      }),
   columns: [
      { header: runtimeT('headerLine36'), value: (row) => row.id, kind: TEXT },
      {
         header: runtimeT('headerLine37'),
         value: (row) => row.name,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine38'),
         value: (row) => row.email,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine39'),
         value: (row) => row.phone,
         kind: TEXT,
      },
      {
         header: runtimeT('headerLine41'),
         value: (row) =>
            row.roles.length > 0
               ? runtimeT('adminLine14')
               : runtimeT('messageLine42'),
      },
      { header: runtimeT('headerLine44'), value: status },
      {
         header: runtimeT('headerLine46'),
         value: (row) => row.createdAt,
         kind: DATE,
      },
      {
         header: runtimeT('headerLine51'),
         value: (row) => row._count.orders,
         kind: NUMBER,
      },
      {
         header: runtimeT('headerLine56'),
         value: (row) =>
            row.roles
               .map((entry) => ROLE_LABELS[entry.role.id] ?? entry.role.id)
               .join(runtimeT('roles_map_entry_ROLE_LABELS_Line60')),
      },
   ],
})
