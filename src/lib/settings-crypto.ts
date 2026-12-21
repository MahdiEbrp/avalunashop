import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

const APP_SETTINGS_ENCRYPTION_KEY_IS_NOT_CONFIGURED =
   'APP_SETTINGS_ENCRYPTION_KEY is not configured' as const
const COMMA_SEPARATOR = ',' as const
const HEX_BUFFER_FROM_RAW_HEX = 'hex' as const
const BASE64 = 'base64' as const
const LIMIT_32 = 32
const APP_SETTINGS_ENCRYPTION_KEY_MUST_ENCODE_EXACTLY_32_BYTES =
   'APP_SETTINGS_ENCRYPTION_KEY must encode exactly 32 bytes' as const
const SECRET_FIELD_SEPARATOR = '\u001F' as const
const UTF8 = 'utf8' as const
const SETTING_SECRET_REQUIRED_2 = 'SETTING_SECRET_REQUIRED' as const
const LIMIT_12 = 12
const DOT_SEPARATOR = '.' as const
const INVALID_ENCRYPTED_SETTING_2 = 'INVALID_ENCRYPTED_SETTING' as const

const ALGORITHM = 'aes-256-gcm'
const LEGACY_VERSION = 'v1'
const CURRENT_VERSION = 'v2'

/**
 * Which stored secret a ciphertext belongs to.
 *
 * The authenticated additional data (AAD) binds a ciphertext to one column of
 * one row: a blob moved by hand — or by a bug that copies gateway credentials
 * into the shipping-carrier table — no longer decrypts, so a misrouted secret
 * fails closed instead of silently working for the wrong integration.
 */
export interface SettingSecretPurpose {
   /** The Prisma table that owns the value, e.g. `PaymentProvider`. */
   table: string
   /** The unique column that identifies the row, e.g. `code`. */
   idColumn: string
   /** That column's stored value for the row. */
   id: string
   /** The encrypted column, e.g. `credentialsEncrypted`. */
   column: string
}

/**
 * Key rotation: `APP_SETTINGS_ENCRYPTION_KEY` encrypts; every key in
 * `APP_SETTINGS_ENCRYPTION_KEY_PREVIOUS` (comma-separated) is still accepted
 * for decryption, so a compromised key can be replaced without the operator
 * having to re-enter every stored credential in the same deploy.
 */
function primaryKey(): string {
   const raw = process.env.APP_SETTINGS_ENCRYPTION_KEY
   if (!raw) throw new Error(APP_SETTINGS_ENCRYPTION_KEY_IS_NOT_CONFIGURED)

   return raw
}

/** Encryption only ever uses the current key; previous keys are read-only. */
function encryptionKey(): Buffer {
   return decodeKey(primaryKey())
}

/** Decryption walks the current key first, then every rotated-out key. */
function decryptionKeys(): Buffer[] {
   const previous = (process.env.APP_SETTINGS_ENCRYPTION_KEY_PREVIOUS ?? '')
      .split(COMMA_SEPARATOR)
      .map((value) => value.trim())
      .filter(Boolean)

   return [primaryKey(), ...previous].map((value) => decodeKey(value))
}

function decodeKey(raw: string): Buffer {
   const key = /^[a-f0-9]{64}$/i.test(raw)
      ? Buffer.from(raw, HEX_BUFFER_FROM_RAW_HEX)
      : Buffer.from(raw, BASE64)

   if (key.length !== LIMIT_32) {
      throw new Error(APP_SETTINGS_ENCRYPTION_KEY_MUST_ENCODE_EXACTLY_32_BYTES)
   }

   return key
}

function encodePurpose(purpose: SettingSecretPurpose): Buffer {
   return Buffer.from(
      [purpose.table, purpose.idColumn, purpose.id, purpose.column].join(
         SECRET_FIELD_SEPARATOR
      ),
      UTF8
   )
}

/**
 * Encrypt a server-side setting before persisting it.
 *
 * `v2` binds the ciphertext to `purpose`; the same ciphertext also authenticates
 * its own context, so a blob cannot be replayed under another purpose.
 */
export function encryptSettingSecret(
   value: string,
   purpose: SettingSecretPurpose
) {
   if (!value) throw new Error(SETTING_SECRET_REQUIRED_2)

   const key = encryptionKey()
   const iv = randomBytes(LIMIT_12)
   const cipher = createCipheriv(ALGORITHM, key, iv)
   cipher.setAAD(encodePurpose(purpose))

   const ciphertext = Buffer.concat([
      cipher.update(value, UTF8),
      cipher.final(),
   ])

   return [
      CURRENT_VERSION,
      iv.toString(BASE64),
      cipher.getAuthTag().toString(BASE64),
      ciphertext.toString(BASE64),
   ].join(DOT_SEPARATOR)
}

function decryptWithKeys(
   key: Buffer,
   iv: Buffer,
   tag: Buffer,
   ciphertext: Buffer,
   purpose?: SettingSecretPurpose
): string {
   const decipher = createDecipheriv(ALGORITHM, key, iv)
   decipher.setAuthTag(tag)
   if (purpose) decipher.setAAD(encodePurpose(purpose))

   return Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
   ]).toString(UTF8)
}

/**
 * Decrypt a secret only in trusted server-side modules.
 *
 * `purpose` is required for anything written by `v2`. Rows written before AAD
 * existed are still `v1` and are read with the legacy, unbound layout so an
 * in-place upgrade never breaks a live deployment; re-saving the setting from
 * the admin panel rewrites the row as `v2`.
 */
export function decryptSettingSecret(
   value: string,
   purpose?: SettingSecretPurpose
) {
   const [version, iv, tag, ciphertext, ...extra] = value.split(DOT_SEPARATOR)
   if (!iv || !tag || !ciphertext || extra.length > 0) {
      throw new Error(INVALID_ENCRYPTED_SETTING_2)
   }

   const ivBytes = Buffer.from(iv, BASE64)
   const tagBytes = Buffer.from(tag, BASE64)
   const ciphertextBytes = Buffer.from(ciphertext, BASE64)

   if (version === CURRENT_VERSION) {
      if (!purpose) throw new Error(INVALID_ENCRYPTED_SETTING_2)

      for (const key of decryptionKeys()) {
         try {
            return decryptWithKeys(
               key,
               ivBytes,
               tagBytes,
               ciphertextBytes,
               purpose
            )
         } catch {
            /* Try the previous key before reporting a malformed blob. */
         }
      }

      throw new Error(INVALID_ENCRYPTED_SETTING_2)
   }

   if (version === LEGACY_VERSION) {
      for (const key of decryptionKeys()) {
         try {
            return decryptWithKeys(key, ivBytes, tagBytes, ciphertextBytes)
         } catch {
            /* Same rotation walk as above. */
         }
      }
   }

   throw new Error(INVALID_ENCRYPTED_SETTING_2)
}
