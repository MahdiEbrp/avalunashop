import prisma from '@/lib/prisma'
import {
   type SettingSecretPurpose,
   decryptSettingSecret,
   encryptSettingSecret,
} from '@/lib/settings-crypto'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import hardcodeMessages from '@/message/fa.json'
import { createTranslator as createRuntimeTranslator } from 'next-intl'

const APP_SETTING = 'AppSetting' as const
const STRING_ID_COLUMN_KEY = 'key' as const
const VALUE_ENCRYPTED = 'valueEncrypted' as const
const SECRET = 'Secret' as const
const APP_SETTING_UNSEAL_2 = '[APP_SETTING_UNSEAL]' as const
const APP_SETTING_READ_2 = '[APP_SETTING_READ]' as const
const APP_SETTING_LIST_2 = '[APP_SETTING_LIST]' as const
const SECRET_2 = 'secret' as const
const SETTING = 'setting' as const
const MISSING = 'missing' as const
const DATABASE = 'database' as const
const ENVIRONMENT = 'environment' as const

const RUNTIME_MESSAGE_NAMESPACE = 'hardcodeMigration.lib_app_secrets' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

/**
 * The settings screen's data layer: one table, two kinds of row.
 *
 * A **setting** is plain text an operator can read back — a store name, a
 * support number. A **secret** is sealed with `APP_SETTINGS_ENCRYPTION_KEY` and
 * is write-only from the screen: the list says it exists, never what it is.
 *
 * `SECRET_DEFINITIONS` is different in kind. Those keys are declared in code
 * with a module reading them, so they cannot be deleted from the screen even
 * though their value is editable. Everything else is the operator's own.
 */

export type SettingKind = 'setting' | 'secret'

/** Marks where a value came from, which is the only thing a secret reveals. */
export type ValueSource = 'database' | 'environment' | 'missing'

/** A key the code knows and reads. Editing its value is ordinary; deleting it
 *  would leave a caller with nothing to fall back to, so it is refused. */
export interface SecretDefinition {
   key: string
   label: string
   group: string
   /** The environment variable consulted when no active row exists. */
   env: string | null
   hint: string
   /** `setting` keys are readable from the screen; `secret` keys are not. */
   kind: SettingKind
   /** A sane starting value for a key the operator has not set yet. */
   defaultValue?: string
}

/**
 * Every key the code reads.
 *
 * This list is not a permission list — an operator may add any key of their own
 * through the screen. It is the set of keys with a *reader*: the ones where a
 * wrong value breaks something, and where a deletion would break it silently.
 */
export const SECRET_DEFINITIONS: readonly SecretDefinition[] = [
   /* Readable settings, so an operator can see what is configured. */
   {
      key: 'store-name',
      label: runtimeT('labelLine51'),
      group: 'store',
      env: null,
      hint: runtimeT('hintLine54'),
      kind: 'setting',
      defaultValue: runtimeT('defaultValueLine56'),
   },
   {
      key: 'store-support-phone',
      label: runtimeT('labelLine60'),
      group: 'store',
      env: null,
      hint: runtimeT('hintLine63'),
      kind: 'setting',
   },
   {
      key: 'store-currency-label',
      label: runtimeT('labelLine68'),
      group: 'store',
      env: null,
      hint: runtimeT('hintLine71'),
      kind: 'setting',
      defaultValue: runtimeT('defaultValueLine73'),
   },
   {
      key: 'orders-auto-approve',
      label: runtimeT('labelLine77'),
      group: 'orders',
      env: null,
      hint: runtimeT('hintLine80'),
      kind: 'setting',
      defaultValue: 'false',
   },
   /* The «ایمیل و پیامک» screen's readable half. The secrets themselves are
      `smtp-password` and `sms-api-key` below; these are the fields an
      operator may read back. */
   {
      key: 'mail-from-name',
      label: runtimeT('mailFromNameLabel'),
      group: 'mail',
      env: null,
      hint: runtimeT('mailFromNameHint'),
      kind: 'setting',
   },
   {
      key: 'mail-from-address',
      label: runtimeT('mailFromAddressLabel'),
      group: 'mail',
      env: null,
      hint: runtimeT('mailFromAddressHint'),
      kind: 'setting',
   },
   {
      key: 'sms-provider',
      label: runtimeT('smsProviderLabel'),
      group: 'sms',
      env: null,
      hint: runtimeT('smsProviderHint'),
      kind: 'setting',
      defaultValue: 'sms.ir',
   },
   {
      key: 'sms-sender',
      label: runtimeT('smsSenderLabel'),
      group: 'sms',
      env: null,
      hint: runtimeT('smsSenderHint'),
      kind: 'setting',
   },
   /* Write-only secrets. */
   {
      key: 'tabapay-merchant-key',
      label: runtimeT('labelLine87'),
      group: 'payment',
      env: 'TABAPAY_MERCHANT_KEY',
      hint: runtimeT('hintLine90'),
      kind: 'secret',
   },
   {
      key: 'tabapay-cluster',
      label: runtimeT('labelLine95'),
      group: 'payment',
      env: null,
      hint: runtimeT('hintLine98'),
      kind: 'secret',
   },
   {
      key: 'smtp-password',
      label: runtimeT('labelLine103'),
      group: 'mail',
      env: 'MAIL_SMTP_PASS',
      hint: runtimeT('hintLine106'),
      kind: 'secret',
   },
   {
      key: 'sms-api-key',
      label: runtimeT('labelLine111'),
      group: 'sms',
      env: 'SMS_API_KEY',
      hint: runtimeT('hintLine114'),
      kind: 'secret',
   },
   {
      key: 'blob-read-write-token',
      label: runtimeT('labelLine119'),
      group: 'storage',
      env: 'BLOB_READ_WRITE_TOKEN',
      hint: runtimeT('hintLine122'),
      kind: 'secret',
   },
] as const

const BY_KEY = new Map(
   SECRET_DEFINITIONS.map((definition) => [definition.key, definition])
)

export function isSystemKey(key: string): boolean {
   return BY_KEY.has(key)
}

export function secretDefinition(key: string): SecretDefinition | null {
   return BY_KEY.get(key) ?? null
}

/** The AAD that binds a ciphertext to one row of `AppSetting`. */
function purposeFor(key: string): SettingSecretPurpose {
   return {
      table: APP_SETTING,
      idColumn: STRING_ID_COLUMN_KEY,
      id: key,
      column: VALUE_ENCRYPTED,
   }
}

export function sealValue(key: string, value: string): string {
   return encryptSettingSecret(value, purposeFor(key))
}

export function unsealValue(key: string, blob: string): string {
   return decryptSettingSecret(blob, purposeFor(key))
}

/**
 * Reads one key, whatever its kind.
 *
 * Order: an active row first, then the environment variable for a declared key,
 * then `null`. `null` means "nobody set it", which is different from `''` — a
 * caller should switch its feature off rather than send a blank header.
 *
 * A row sealed under a key this deployment no longer has is reported as
 * `null` (or the variable) instead of throwing: a page load must not die
 * because an operator rotated the encryption key.
 */
/**
 * The stored row's value only, with no environment fallback.
 *
 * For callers that combine a secret with other stored fields (the SMTP
 * account): silently pairing a database username with an environment
 * password meant for a different account would authenticate as nobody.
 */
export async function readStoredValue(key: string): Promise<string | null> {
   try {
      const row = await prisma.appSetting.findUnique({ where: { key } })
      if (!row?.isActive) return null
      // This is a public type discriminant, not a secret comparison.
      // eslint-disable-next-line security/detect-possible-timing-attacks -- No sensitive input is compared.
      if (row.kind === SECRET) {
         try {
            return unsealValue(key, row.valueEncrypted ?? '')
         } catch (error) {
            console.error(APP_SETTING_UNSEAL_2, key, error)
            return null
         }
      }
      return typeof row.value === 'string' ? row.value : null
   } catch (error) {
      console.error(APP_SETTING_READ_2, key, error)
      return null
   }
}

export async function readValue(key: string): Promise<string | null> {
   const definition = secretDefinition(key)

   try {
      const row = await prisma.appSetting.findUnique({ where: { key } })
      if (row?.isActive) {
         // This is a public type discriminant, not a secret comparison.
         // eslint-disable-next-line security/detect-possible-timing-attacks -- No sensitive input is compared.
         if (row.kind === SECRET) {
            try {
               return unsealValue(key, row.valueEncrypted ?? '')
            } catch (error) {
               console.error(APP_SETTING_UNSEAL_2, key, error)
            }
         } else if (typeof row.value === 'string') {
            return row.value
         }
      }
   } catch (error) {
      /* The table may not exist yet on a database whose migration has not run;
         an environment variable is still a valid answer. */
      console.error(APP_SETTING_READ_2, key, error)
   }

   if (!definition?.env) return null

   /* An empty variable is "not set": `''` would look configured to a caller
      that only checks for null, and send a blank header. */
   return process.env[definition.env]?.trim() || null
}

/** A readable setting's value, with the declared default as the last resort. */
export async function readSetting(key: string): Promise<string | null> {
   const value = await readValue(key)
   if (value !== null) return value

   return secretDefinition(key)?.defaultValue ?? null
}

/** Kept as the name the payment and upload code already import. */
export const readSecret = readValue

export interface SettingRow {
   id: string
   key: string
   label: string
   group: string
   kind: SettingKind
   hint: string
   /** Plain value for a setting. Null for a secret, always. */
   value: string | null
   source: ValueSource
   isActive: boolean
   isSystem: boolean
   updatedAt: string | null
   updatedBy: string | null
}

/**
 * The list the screen renders.
 *
 * A secret's `value` is always null here, and that is not a formatting choice:
 * the route that serves this list never unseals anything, so a bug in the
 * component cannot print a credential.
 */
export async function listSettings(): Promise<SettingRow[]> {
   let rows: {
      id: string
      key: string
      label: string | null
      group: string
      kind: string
      value: string | null
      valueUpdatedAt: Date
      isActive: boolean
      isSystem: boolean
      updatedBy: string | null
   }[] = []

   try {
      rows = await prisma.appSetting.findMany({
         select: {
            id: true,
            key: true,
            label: true,
            group: true,
            kind: true,
            value: true,
            valueUpdatedAt: true,
            isActive: true,
            isSystem: true,
            updatedBy: true,
         },
      })
   } catch (error) {
      console.error(APP_SETTING_LIST_2, error)
   }

   const byKey = new Map(rows.map((row) => [row.key, row]))

   const fromRow = (row: (typeof rows)[number]): SettingRow => {
      const kind: SettingKind = row.kind === SECRET ? SECRET_2 : SETTING
      const definition = secretDefinition(row.key)

      let source: ValueSource = MISSING
      if (row.isActive) source = DATABASE
      else if (definition?.env && process.env[definition.env]?.trim()) {
         source = ENVIRONMENT
      }

      return {
         id: row.id,
         key: row.key,
         label: row.label || definition?.label || row.key,
         group: row.group,
         kind,
         hint: definition?.hint ?? '',
         /* A secret is never readable, even by the owner of the screen. */
         value: kind === SECRET_2 ? null : row.value,
         source,
         isActive: row.isActive,
         isSystem: row.isSystem,
         updatedAt: row.valueUpdatedAt.toISOString(),
         updatedBy: row.updatedBy,
      }
   }

   /* Declared keys first, in their declared order, so the screen has a stable
      shape; operator-added keys follow, newest last. */
   const declared = SECRET_DEFINITIONS.flatMap((definition) => {
      const row = byKey.get(definition.key)
      if (row) return [fromRow(row)]

      /* A declared key with no row yet still gets a line: that is what tells
         the operator it exists to be set. */
      const hasEnv = Boolean(
         definition.env && process.env[definition.env]?.trim()
      )

      const formatDeclaredLine325 = () => {
         const formatted = `declared:${definition.key}` as const
         return formatted
      }
      return [
         {
            id: formatDeclaredLine325(),
            key: definition.key,
            label: definition.label,
            group: definition.group,
            kind: definition.kind,
            hint: definition.hint,
            value:
               definition.kind === SETTING
                  ? (definition.defaultValue ?? null)
                  : null,
            source: (hasEnv ? ENVIRONMENT : MISSING) as ValueSource,
            isActive: false,
            isSystem: true,
            updatedAt: null,
            updatedBy: null,
         } satisfies SettingRow,
      ]
   })

   const extra = rows
      .filter((row) => !isSystemKey(row.key))
      .map((row) => fromRow(row))

   return [...declared, ...extra]
}
