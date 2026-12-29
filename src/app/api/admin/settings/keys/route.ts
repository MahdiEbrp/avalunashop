import {
   isSystemKey,
   listSettings,
   sealValue,
   secretDefinition,
} from '@/lib/app-secrets'
import { auditActorRole, recordAudit } from '@/lib/audit'
import { withBrowserMutationReceipt } from '@/lib/browser-mutation-receipt'
import { isPrimaryAdministrator } from '@/lib/permissions'
import prisma from '@/lib/prisma'
import { adminActor, forbidden } from '@/lib/require-permission'
import { RESPONSE_CACHE_NO_STORE } from '@/lib/runtime-contracts'
import { NextResponse } from 'next/server'
import { ZodError, z } from 'zod'

const INVALID_KEY_2 = 'INVALID_KEY' as const
const LIMIT_80 = 80
const LIMIT_40 = 40
const SETTING = 'setting' as const
const SECRET = 'secret' as const
const LIMIT_4096 = 4096
const GENERAL = 'general' as const
const SECRET_2 = 'Secret' as const
const SETTING_2 = 'Setting' as const
const INVALID_SETTING_2 = 'INVALID_SETTING' as const
const SYSTEM_KEY_EXISTS_2 = 'SYSTEM_KEY_EXISTS' as const
const KEY_EXISTS_2 = 'KEY_EXISTS' as const
const SECRET_SET_2 = 'SECRET_SET' as const
const APP_SETTING = 'AppSetting' as const
const ADMIN_SETTINGS_POST_2 = '[ADMIN_SETTINGS_POST]' as const
const NOT_FOUND_2 = 'NOT_FOUND' as const
const VALUE_REQUIRED_ERROR_CODE = 'VALUE_REQUIRED' as const
const ADMIN_SETTINGS_PATCH_2 = '[ADMIN_SETTINGS_PATCH]' as const
const SYSTEM_KEY_PROTECTED_2 = 'SYSTEM_KEY_PROTECTED' as const
const SECRET_DELETE_2 = 'SECRET_DELETE' as const
const ADMIN_SETTINGS_DELETE_2 = '[ADMIN_SETTINGS_DELETE]' as const
const SETTINGS_DELETE_FAILED_2 = 'SETTINGS_DELETE_FAILED' as const
const APP_SETTINGS_ENCRYPTION_KEY_2 = 'APP_SETTINGS_ENCRYPTION_KEY' as const
const ENCRYPTION_KEY_NOT_CONFIGURED_2 = 'ENCRYPTION_KEY_NOT_CONFIGURED' as const
const SETTINGS_SAVE_FAILED_2 = 'SETTINGS_SAVE_FAILED' as const

/**
 * The settings screen's endpoint.
 *
 * Owner only, for the same reason `/admin/gateways` is: these rows are the
 * credentials the store runs on, and a plain `'settings', 'write'` grant would
 * hand them to every administrator.
 *
 * Read once, then three writes: `POST` creates, `PATCH` changes, `DELETE`
 * removes. A secret's value never leaves the server — `GET` reports that a row
 * exists and where it came from, and that is all.
 */
async function isAdminRequest(req: Request) {
   const actor = await adminActor(req)
   return actor !== null && isPrimaryAdministrator(actor.roles)
}

/** `store-name`, `my_key`, `api.v2` — a name a module can look up. */
const KEY_PATTERN = /^[a-z0-9][a-z0-9._-]{1,63}$/

const keySchema = z.string().trim().regex(KEY_PATTERN, INVALID_KEY_2)

const createSchema = z.object({
   key: keySchema,
   label: z.string().trim().max(LIMIT_80).optional(),
   group: z.string().trim().max(LIMIT_40).optional(),
   kind: z.enum([SETTING, SECRET]),
   value: z.string().min(1).max(LIMIT_4096),
   isActive: z.boolean().optional(),
})

const updateSchema = z.object({
   key: keySchema,
   label: z.string().trim().max(LIMIT_80).optional(),
   group: z.string().trim().max(LIMIT_40).optional(),
   /* Absent means "leave the value alone", which is the only way to rename a
     setting or switch one off without retyping a secret. */
   value: z.string().min(1).max(LIMIT_4096).optional(),
   isActive: z.boolean().optional(),
})

const deleteSchema = z.object({ key: keySchema })

type UpdateInput = z.infer<typeof updateSchema>

/** What an update of an existing row writes.
 *
 * Separated from the handler because the value arm is the only place a secret
 * is ever sealed, and it must run *only* when a new value was typed: sealing
 * eagerly for a save that did not touch a secret throws on a deployment with no
 * encryption key, for a request that should have been a plain rename.
 */
function updateData(
   input: UpdateInput,
   isSecret: boolean,
   actorId: string | null
) {
   const value = () => {
      if (input.value === undefined) return {}

      const stamped = { valueUpdatedAt: new Date() }
      /* The only place a secret is sealed, and it runs only when a new value
         was actually typed. */
      return isSecret
         ? { ...stamped, valueEncrypted: sealValue(input.key, input.value) }
         : { ...stamped, value: input.value }
   }

   return {
      /* `??` on the blank arm: an operator clearing the label means "no
         label", not the empty string. */
      ...(input.label === undefined ? {} : { label: input.label || null }),
      ...(input.group === undefined ? {} : { group: input.group || GENERAL }),
      ...(input.isActive === undefined ? {} : { isActive: input.isActive }),
      ...value(),
      updatedBy: actorId,
   }
}

/** The row created on the first save of a declared key. */
function createData(
   input: UpdateInput,
   definition: NonNullable<ReturnType<typeof secretDefinition>>,
   value: string,
   actorId: string | null
) {
   const isSecret = definition.kind === SECRET

   return {
      key: input.key,
      label: input.label || definition.label,
      group: input.group || definition.group,
      kind: isSecret ? SECRET_2 : SETTING_2,
      value: isSecret ? null : value,
      valueEncrypted: isSecret ? sealValue(input.key, value) : null,
      isActive: input.isActive ?? true,
      isSystem: true,
      updatedBy: actorId,
   }
}

function invalid(message = INVALID_SETTING_2, issues?: unknown) {
   return NextResponse.json(
      { message, ...(issues ? { issues } : {}) },
      { status: 400 }
   )
}

export async function GET(req: Request) {
   if (!(await isAdminRequest(req))) return forbidden()

   /* No try/catch: `listSettings` already answers a broken table with the
      declared keys, so there is no failure left for this handler to report.
      A catch here would be a branch nothing can reach, which reads as
      "sometimes it 500s" to the next person. */
   return NextResponse.json(
      { settings: await listSettings() },
      { headers: { 'Cache-Control': RESPONSE_CACHE_NO_STORE } }
   )
}

async function POSTImpl(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()

   try {
      const input = createSchema.parse(await req.json())

      /* A declared key already has a line on the screen; creating it again
         would be a second row for one lookup. Editing is the way in. */
      if (isSystemKey(input.key)) {
         return NextResponse.json(
            { message: SYSTEM_KEY_EXISTS_2 },
            { status: 409 }
         )
      }

      const existing = await prisma.appSetting.findUnique({
         where: { key: input.key },
         select: { id: true },
      })
      if (existing) {
         return NextResponse.json({ message: KEY_EXISTS_2 }, { status: 409 })
      }

      const isSecret = input.kind === SECRET
      /* Mutation and audit row commit together: a secret written without
         its trail entry is exactly the silent hole the trail exists to
         prevent, so both live in one transaction. */
      const row = await prisma.$transaction(async (tx) => {
         const created = await tx.appSetting.create({
            data: {
               key: input.key,
               label: input.label || null,
               group: input.group || GENERAL,
               kind: isSecret ? SECRET_2 : SETTING_2,
               /* A secret goes only into the sealed column and a setting only
               into the readable one; the migration's CHECK enforces the same
               rule in the database. */
               value: isSecret ? null : input.value,
               valueEncrypted: isSecret
                  ? sealValue(input.key, input.value)
                  : null,
               isActive: input.isActive ?? true,
               updatedBy: actor.id,
            },
            select: { key: true, kind: true },
         })
         await recordAudit(tx, {
            actorId: actor.id,
            actorRole: auditActorRole(actor.roles),
            action: SECRET_SET_2,
            entityType: APP_SETTING,
            entityId: created.key,
            metadata: { key: created.key, kind: input.kind, created: true },
         })
         return created
      })

      return NextResponse.json({ created: true, key: row.key }, { status: 201 })
   } catch (error) {
      return handleWriteError(error, ADMIN_SETTINGS_POST_2)
   }
}

async function PATCHImpl(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()

   try {
      const input = updateSchema.parse(await req.json())

      const current = await prisma.appSetting.findUnique({
         where: { key: input.key },
         select: { kind: true },
      })

      /* A declared key is rendered before anyone has set it, so the first
         `PATCH` on it creates the row. Any other missing key is a 404: the
         screen never offers a line it did not read from here. */
      const definition = secretDefinition(input.key)

      /* Write and audit commit together (see POST). */
      const writeAndAudit = async (
         write: (
            tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]
         ) => Promise<void>
      ) => {
         await prisma.$transaction(async (tx) => {
            await write(tx)
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: SECRET_SET_2,
               entityType: APP_SETTING,
               entityId: input.key,
               metadata: { key: input.key, isActive: input.isActive },
            })
         })
      }

      if (current) {
         await writeAndAudit(async (tx) => {
            await tx.appSetting.update({
               where: { key: input.key },
               data: updateData(input, current.kind === SECRET_2, actor.id),
            })
         })
      } else {
         /* Reaching here without a definition is the 404 case; the guard is
            written as a `return` so TypeScript narrows `definition` for the
            rest of this branch, with no assertion to silence. */
         if (!definition) {
            return NextResponse.json({ message: NOT_FOUND_2 }, { status: 404 })
         }

         if (input.value === undefined) {
            /* The row does not exist, so there is nothing to keep: a save with
               no value would have to write an empty secret. */
            return NextResponse.json(
               { message: VALUE_REQUIRED_ERROR_CODE },
               { status: 400 }
            )
         }

         const value = input.value
         await writeAndAudit(async (tx) => {
            await tx.appSetting.create({
               data: createData(input, definition, value, actor.id),
            })
         })
      }

      return NextResponse.json({ saved: true, key: input.key })
   } catch (error) {
      return handleWriteError(error, ADMIN_SETTINGS_PATCH_2)
   }
}

async function DELETEImpl(req: Request) {
   const actor = await adminActor(req)
   if (!actor || !isPrimaryAdministrator(actor.roles)) return forbidden()

   try {
      const input = deleteSchema.parse(await req.json())

      /* A key the code reads keeps its row. Removing it would leave the module
         with nothing to fall back to, and the failure would show up somewhere
         else entirely — in a payment that silently does not go through. */
      if (isSystemKey(input.key)) {
         return NextResponse.json(
            { message: SYSTEM_KEY_PROTECTED_2 },
            { status: 409 }
         )
      }

      /* `deleteMany` rather than `delete`: removing a key that has no row is
         what the operator asked for, not a 500. */
      const removed = await prisma.$transaction(async (tx) => {
         const result = await tx.appSetting.deleteMany({
            where: { key: input.key, isSystem: false },
         })
         if (result.count > 0) {
            await recordAudit(tx, {
               actorId: actor.id,
               actorRole: auditActorRole(actor.roles),
               action: SECRET_DELETE_2,
               entityType: APP_SETTING,
               entityId: input.key,
               metadata: { key: input.key },
            })
         }
         return result
      })

      return NextResponse.json({ removed: removed.count })
   } catch (error) {
      if (error instanceof SyntaxError || error instanceof ZodError) {
         return invalid()
      }
      console.error(ADMIN_SETTINGS_DELETE_2, error)
      return NextResponse.json(
         { message: SETTINGS_DELETE_FAILED_2 },
         { status: 500 }
      )
   }
}

/** The shared tail of `POST` and `PATCH`: a body problem is 400, a missing
 *  encryption key is a deployment problem and says so, anything else is 500. */
function handleWriteError(error: unknown, label: string) {
   if (error instanceof SyntaxError) return invalid()
   if (error instanceof ZodError)
      return invalid(INVALID_SETTING_2, error.issues)

   /* Sealing needs `APP_SETTINGS_ENCRYPTION_KEY`. Naming that is the difference
      between a five-minute fix and a silent one. */
   if (
      error instanceof Error &&
      error.message.includes(APP_SETTINGS_ENCRYPTION_KEY_2)
   ) {
      return NextResponse.json(
         { message: ENCRYPTION_KEY_NOT_CONFIGURED_2 },
         { status: 503 }
      )
   }

   console.error(label, error)
   return NextResponse.json(
      { message: SETTINGS_SAVE_FAILED_2 },
      { status: 500 }
   )
}

export const POST = withBrowserMutationReceipt(POSTImpl)
export const PATCH = withBrowserMutationReceipt(PATCHImpl)
export const DELETE = withBrowserMutationReceipt(DELETEImpl)
