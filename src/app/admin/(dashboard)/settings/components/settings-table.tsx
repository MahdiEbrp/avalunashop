'use client'

import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import { type Status, StatusBadge } from '@/components/admin/ui/status-badge'
import { ButtonBase } from '@/components/ui/button-base'
import {
   DropdownMenu,
   DropdownMenuContent,
   DropdownMenuItem,
   DropdownMenuSeparator,
   DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { SelectField } from '@/components/ui/select-field'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import {
   EyeIcon,
   EyeOffIcon,
   LockIcon,
   MoreHorizontalIcon,
   PencilIcon,
   PlusIcon,
   Trash2Icon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import * as React from 'react'

const NUMERIC = 'numeric' as const
const TWO_DIGIT_FORMAT = '2-digit' as const
const SECRET = 'secret' as const
const EMPTY_VALUE_MARKER = '—' as const
const API_ADMIN_SETTINGS_KEYS = '/api/admin/settings/keys' as const
const HTTP_POST_METHOD = 'POST' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const FAILED_2 = 'FAILED' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const EDIT = 'edit' as const
const DELETE_2 = 'delete' as const
const KEY_EXISTS_2 = 'KEY_EXISTS' as const
const SYSTEM_KEY_EXISTS_2 = 'SYSTEM_KEY_EXISTS' as const
const SYSTEM_KEY_PROTECTED_2 = 'SYSTEM_KEY_PROTECTED' as const
const INVALID_KEY_2 = 'INVALID_KEY' as const
const ENCRYPTION_KEY_NOT_CONFIGURED_2 = 'ENCRYPTION_KEY_NOT_CONFIGURED' as const
const PASSWORD = 'password' as const
const TEXT_TYPE_DRAFT_KIND_SE = 'text' as const
const CANCEL = 'cancel' as const
const SAVING = 'saving' as const
const SAVE_CHANGES = 'saveChanges' as const

/**
 * The settings screen, built the way the users screen is: a table with a
 * per-row menu, a button that opens a dialog to add, and a confirm before a
 * delete.
 *
 * The one rule that shapes every row: a **secret** is write-only. The table
 * shows that it exists and where it came from, never its value, and the edit
 * dialog's value field starts empty with a note saying so. A **setting** is
 * ordinary text and is shown and edited in place.
 */
export interface SettingRowView {
   id: string
   key: string
   label: string
   group: string
   kind: 'setting' | 'secret'
   hint: string
   value: string | null
   source: 'database' | 'environment' | 'missing'
   isActive: boolean
   isSystem: boolean
   updatedAt: string | null
   updatedBy: string | null
}

interface SettingDraft {
   key: string
   label: string
   group: string
   kind: 'setting' | 'secret'
   value: string
}

const EMPTY_DRAFT: SettingDraft = {
   key: '',
   label: '',
   group: 'general',
   kind: 'setting',
   value: '',
}

const SOURCE_TONE: Record<SettingRowView['source'], Status> = {
   database: 'success',
   environment: 'info',
   missing: 'warning',
}

function shortDate(value: string | null) {
   if (!value) return null
   const parsed = new Date(value)
   if (Number.isNaN(parsed.getTime())) return null

   return new Intl.DateTimeFormat(PERSIAN_FORMAT_LOCALE, {
      year: NUMERIC,
      month: TWO_DIGIT_FORMAT,
      day: TWO_DIGIT_FORMAT,
   }).format(parsed)
}

/** The three origins a value can have, as text. A map rather than a chain of
 *  ternaries because the third arm is "missing" — the one an operator is
 *  actually looking for, and the easiest to lose in a nested conditional. */
const SOURCE_LABEL = {
   database: 'sourceDatabase',
   environment: 'sourceEnvironment',
   missing: 'sourceMissing',
} as const

function sourceLabel(
   t: ReturnType<typeof useTranslations<'adminSettings'>>,
   source: SettingRowView['source']
) {
   return t(SOURCE_LABEL[source])
}

/** The value cell: readable text for a setting, a lock for a secret. */
function ValueCell({
   item,
   revealed,
   onToggle,
}: Readonly<{
   item: SettingRowView
   revealed: boolean
   onToggle: () => void
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminSettings)

   // Comparing a setting kind, not a secret value.
   // eslint-disable-next-line security/detect-possible-timing-attacks -- Setting kinds are public discriminants, not secrets.
   if (item.kind === SECRET) {
      return (
         <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <LockIcon className="size-3.5" aria-hidden />
            {t('valueWriteOnly')}
         </span>
      )
   }

   const value = item.value ?? ''
   if (!revealed) {
      return (
         <ButtonBase
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
            aria-label={t('valueReveal')}
         >
            <EyeIcon className="size-3.5" aria-hidden />
            {t('valueHidden')}
         </ButtonBase>
      )
   }

   return (
      <span className="flex items-center gap-1.5">
         <span className="font-mono text-xs" dir="ltr">
            {value || EMPTY_VALUE_MARKER}
         </span>
         <ButtonBase
            type="button"
            onClick={onToggle}
            aria-label={t('valueHide')}
            className="text-muted-foreground hover:text-foreground"
         >
            <EyeOffIcon className="size-3.5" aria-hidden />
         </ButtonBase>
      </span>
   )
}

export function SettingsTable({
   initial,
}: Readonly<{ initial: SettingRowView[] }>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const [rows, setRows] = React.useState(initial)
   const [revealed, setRevealed] = React.useState<string[]>([])
   const [draft, setDraft] = React.useState<SettingDraft | null>(null)
   const [removing, setRemoving] = React.useState<SettingRowView | null>(null)
   const [busy, setBusy] = React.useState(false)
   const [problem, setProblem] = React.useState('')

   /* One line of state: the keys whose value is on screen. A toggle written
      inline in the row was nested four closures deep, and every closure is a
      place the key can be captured wrong. */
   const toggleRevealed = (key: string) => {
      setRevealed((current) =>
         current.includes(key)
            ? current.filter((entry) => entry !== key)
            : [...current, key]
      )
   }

   const reload = React.useCallback(async () => {
      const response = await fetch(API_ADMIN_SETTINGS_KEYS, {
         cache: FETCH_CACHE_NO_STORE,
      })
      const payload = (await response.json()) as { settings?: SettingRowView[] }
      if (response.ok && payload.settings) setRows(payload.settings)
   }, [])

   const openCreate = () => {
      setProblem('')
      setDraft({ ...EMPTY_DRAFT })
   }

   const openEdit = (item: SettingRowView) => {
      setProblem('')
      setDraft({
         key: item.key,
         label: item.label,
         group: item.group,
         kind: item.kind,
         /* Never the stored value: for a setting it is prefilled so an edit is
            an edit, and for a secret it is blank because the server cannot
            hand it back. */
         value: item.kind === SECRET ? '' : (item.value ?? ''),
      })
   }

   const submit = async (event: { preventDefault: () => void }) => {
      event.preventDefault()
      /* v8 ignore next 1 -- the form is only rendered while `draft` is set */
      if (!draft) return
      setBusy(true)
      setProblem('')

      const creating =
         draft.key !== '' && !rows.some((row) => row.key === draft.key)
      try {
         const response = await fetch(API_ADMIN_SETTINGS_KEYS, {
            method: creating ? HTTP_POST_METHOD : HTTP_PATCH_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify(saveBody(draft, creating)),
         })
         const payload = (await response.json()) as { message?: string }
         /* v8 ignore next 1 -- the fallback is the same string `problemFor`
            already turns into the generic line, so no input can tell the two
            apart; the `??` is there so the thrown error still has a message */
         if (!response.ok) throw new Error(payload.message ?? FAILED_2)

         setDraft(null)
         await reload()
      } catch (error) {
         setProblem(problemFor(t, error instanceof Error ? error.message : ''))
      } finally {
         setBusy(false)
      }
   }

   const remove = async () => {
      /* v8 ignore next 1 -- the confirm is only rendered while `removing` is set */
      if (!removing) return
      setBusy(true)
      setProblem('')

      try {
         const response = await fetch(API_ADMIN_SETTINGS_KEYS, {
            method: HTTP_DELETE_METHOD,
            headers: { 'content-type': JSON_CONTENT_TYPE },
            body: JSON.stringify({ key: removing.key }),
         })
         const payload = (await response.json()) as { message?: string }
         /* v8 ignore next 1 -- same as the save path: the fallback is a code
            `problemFor` maps to the generic line either way */
         if (!response.ok) throw new Error(payload.message ?? FAILED_2)

         setRemoving(null)
         await reload()
      } catch (error) {
         setProblem(problemFor(t, error instanceof Error ? error.message : ''))
         setRemoving(null)
      } finally {
         setBusy(false)
      }
   }

   const groupNames = [...new Set(rows.map((row) => row.group))]

   return (
      <section className="space-y-4 rounded-xl border p-5">
         <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
               <h2 className="text-lg font-semibold">
                  {t('keysSectionTitle')}
               </h2>
               <p className="mt-1 text-sm text-muted-foreground">
                  {t('keysSectionDesc')}
               </p>
            </div>
            <Button type="button" onClick={openCreate} className="gap-2">
               <PlusIcon className="size-4" aria-hidden />
               {t('keyAdd')}
            </Button>
         </div>

         {/* One line, in whichever place the operator is looking: inside the
             dialog while it is open, and on the table only for a failure that
             happened with no dialog (a delete that was refused). */}
         {problem && !draft ? (
            <p role="alert" className="rounded-lg border p-3 text-sm">
               {problem}
            </p>
         ) : null}

         {groupNames.map((group) => (
            <div key={group} className="space-y-2">
               <h3 className="text-sm font-semibold">{group}</h3>
               <div className="relative overflow-x-auto rounded-lg border">
                  <table className="w-full text-sm">
                     <caption className="sr-only">{group}</caption>
                     <thead className="bg-muted/40 text-xs text-muted-foreground">
                        <tr>
                           <th scope="col" className="p-2 text-start">
                              {t('tableName')}
                           </th>
                           <th scope="col" className="p-2 text-start">
                              {t('tableValue')}
                           </th>
                           <th scope="col" className="p-2 text-start">
                              {t('tableSource')}
                           </th>
                           <th scope="col" className="p-2 text-start">
                              {t('tableUpdated')}
                           </th>
                           <th scope="col" className="p-2">
                              <span className="sr-only">{t('colActions')}</span>
                           </th>
                        </tr>
                     </thead>
                     <tbody>
                        {rows
                           .filter((row) => row.group === group)
                           .map((item) => {
                              const formatSettingItemKey = () => {
                                 const formatted =
                                    `setting-${item.key}` as const
                                 return formatted
                              }
                              return (
                                 <tr
                                    key={item.key}
                                    className="border-t"
                                    data-testid={formatSettingItemKey()}
                                 >
                                    <td className="p-2">
                                       <div className="flex items-center gap-1.5">
                                          <span className="font-medium">
                                             {item.label}
                                          </span>
                                          {item.isSystem ? (
                                             <StatusBadge status="neutral">
                                                {t('badgeSystem')}
                                             </StatusBadge>
                                          ) : null}
                                       </div>
                                       <span
                                          className="font-mono text-xs text-muted-foreground"
                                          dir="ltr"
                                       >
                                          {item.key}
                                       </span>
                                    </td>
                                    <td className="p-2">
                                       <ValueCell
                                          item={item}
                                          revealed={revealed.includes(item.key)}
                                          onToggle={() => {
                                             toggleRevealed(item.key)
                                          }}
                                       />
                                    </td>
                                    <td className="p-2">
                                       <StatusBadge
                                          status={SOURCE_TONE[item.source]}
                                       >
                                          {sourceLabel(t, item.source)}
                                       </StatusBadge>
                                    </td>
                                    <td className="p-2 text-xs text-muted-foreground">
                                       {shortDate(item.updatedAt) ??
                                          EMPTY_VALUE_MARKER}
                                       {item.updatedBy ? (
                                          <span className="block text-xs opacity-70">
                                             {item.updatedBy}
                                          </span>
                                       ) : null}
                                    </td>
                                    <td className="p-2 text-end">
                                       <DropdownMenu>
                                          <DropdownMenuTrigger asChild>
                                             <Button
                                                variant="ghost"
                                                size="sm"
                                                className="size-8 p-0"
                                                aria-label={t('colActions')}
                                             >
                                                <MoreHorizontalIcon className="size-4" />
                                             </Button>
                                          </DropdownMenuTrigger>
                                          <DropdownMenuContent
                                             align="end"
                                             className="w-44"
                                          >
                                             <DropdownMenuItem
                                                onSelect={() => {
                                                   openEdit(item)
                                                }}
                                             >
                                                <PencilIcon className="size-4" />
                                                {commonT(EDIT)}
                                             </DropdownMenuItem>
                                             {/* A declared key cannot be
                                              deleted: a module reads it, and
                                              its failure would surface
                                              somewhere else entirely. */}
                                             {item.isSystem ? null : (
                                                <>
                                                   <DropdownMenuSeparator />
                                                   {/* The red sits on the inner
                                                    button, as on the users
                                                    table: the item owns its
                                                    own colour, and a
                                                    destructive variant is a
                                                    design decision this menu
                                                    does not get to make. */}
                                                   <DropdownMenuItem asChild>
                                                      <ButtonBase
                                                         type="button"
                                                         onClick={() => {
                                                            setRemoving(item)
                                                         }}
                                                         className="flex w-full items-center gap-2 text-destructive"
                                                      >
                                                         <Trash2Icon className="size-4" />
                                                         {commonT(DELETE_2)}
                                                      </ButtonBase>
                                                   </DropdownMenuItem>
                                                </>
                                             )}
                                          </DropdownMenuContent>
                                       </DropdownMenu>
                                    </td>
                                 </tr>
                              )
                           })}
                     </tbody>
                  </table>
               </div>
            </div>
         ))}

         {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('keysEmpty')}</p>
         ) : null}

         <p className="text-xs text-muted-foreground">{t('keysNote')}</p>

         {draft ? (
            <SettingDialog
               draft={draft}
               isNew={!rows.some((row) => row.key === draft.key)}
               busy={busy}
               problem={problem}
               /* A plain setter would be correct here only because `draft`
                  lives in this component: the dialog's own handlers build the
                  next draft from the `draft` prop they rendered with, so a
                  functional update inside the dialog would lose a keystroke.
                  Passing the setter keeps one owner of the state. */
               onChange={(next) => {
                  setDraft(next)
               }}
               onCancel={() => {
                  setDraft(null)
               }}
               onSubmit={submit}
            />
         ) : null}

         <ConfirmDialog
            open={removing !== null}
            onOpenChange={(open) => {
               /* v8 ignore next 1 -- Radix only calls this with `true` when it
                  opens the dialog itself; this one is fully controlled */
               if (!open) setRemoving(null)
            }}
            title={t('keyDeleteTitle')}
            /* The label, then the key: a row with neither would ask
               "« » حذف شود؟" — a dialog that names nothing is worse than one
               that names the identifier. */
            description={t('keyDeleteBody', {
               key: removing?.label || removing?.key || '',
            })}
            confirmLabel={t('keyDeleteConfirm')}
            loading={busy}
            onConfirm={() => {
               void remove()
            }}
         />
      </section>
   )
}

/** The body for a save. Split out of the submit handler because the two shapes
 *  (create, and edit-with-or-without-a-new-secret) are three ternaries deep in
 *  one expression, which is where a missing field hides. */
function saveBody(draft: SettingDraft, creating: boolean) {
   if (creating) {
      return {
         key: draft.key,
         label: draft.label,
         group: draft.group,
         kind: draft.kind,
         /* A new row needs a value; the route answers 400 without one, and the
            button stays clickable so that message is the explanation. */
         ...(draft.value ? { value: draft.value } : {}),
      }
   }

   const base = { key: draft.key, label: draft.label, group: draft.group }
   /* An empty field on a secret edit means "leave the stored value alone"; on
      a setting it is a deliberately empty value, which the route accepts. */
   // Comparing a setting kind, not a secret value.
   // eslint-disable-next-line security/detect-possible-timing-attacks -- Setting kinds are public discriminants, not secrets.
   if (draft.kind === SECRET) {
      return draft.value ? { ...base, value: draft.value } : base
   }

   return { ...base, value: draft.value }
}

/** The route's refusals, each with its own line. */
function problemFor(
   t: ReturnType<typeof useTranslations<'adminSettings'>>,
   code: string
) {
   switch (code) {
      case KEY_EXISTS_2: {
         return t('errKeyExists')
      }
      case SYSTEM_KEY_EXISTS_2: {
         return t('errSystemKeyExists')
      }
      case SYSTEM_KEY_PROTECTED_2: {
         return t('errSystemKeyProtected')
      }
      case INVALID_KEY_2: {
         return t('errKeyInvalid')
      }
      case ENCRYPTION_KEY_NOT_CONFIGURED_2: {
         return t('errEncryptionKey')
      }
      default: {
         return t('errSaveFailed')
      }
   }
}

/** Add or edit, in a plain dialog. A separate component so the table body keeps
 *  one job: rendering rows. */
function SettingDialog({
   draft,
   isNew,
   busy,
   problem,
   onChange,
   onCancel,
   onSubmit,
}: Readonly<{
   draft: SettingDraft
   isNew: boolean
   busy: boolean
   problem: string
   onChange: (next: SettingDraft) => void
   onCancel: () => void
   onSubmit: (event: { preventDefault: () => void }) => Promise<void>
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)

   return (
      <div
         role="dialog"
         aria-modal="true"
         aria-label={isNew ? t('keyAdd') : t('keyEdit')}
         className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4"
      >
         <form
            onSubmit={(event) => {
               void onSubmit(event)
            }}
            className="w-full max-w-md space-y-4 rounded-xl bg-background p-5 shadow-lg"
         >
            <h3 className="text-lg font-semibold">
               {isNew ? t('keyAdd') : t('keyEdit')}
            </h3>

            {problem ? (
               <p role="alert" className="rounded-lg border p-2 text-sm">
                  {problem}
               </p>
            ) : null}

            <label className="block space-y-1 text-sm">
               <span>{t('fieldKey')}</span>
               <Input
                  dir="ltr"
                  value={draft.key}
                  /* The key is the lookup name. Renaming it would silently
                     orphan whatever reads it, so an existing key is fixed. */
                  readOnly={!isNew}
                  onChange={(event) => {
                     onChange({ ...draft, key: event.target.value })
                  }}
               />
               <span className="block text-xs text-muted-foreground">
                  {t('fieldKeyHint')}
               </span>
            </label>

            <label className="block space-y-1 text-sm">
               <span>{t('fieldLabel')}</span>
               <Input
                  value={draft.label}
                  onChange={(event) => {
                     onChange({ ...draft, label: event.target.value })
                  }}
               />
            </label>

            <label className="block space-y-1 text-sm">
               <span>{t('fieldGroup')}</span>
               <Input
                  value={draft.group}
                  onChange={(event) => {
                     onChange({ ...draft, group: event.target.value })
                  }}
               />
            </label>

            {isNew ? (
               <label className="block space-y-1 text-sm">
                  <span>{t('fieldKind')}</span>
                  <SelectField
                     className="h-10 w-full rounded-md border bg-background px-3"
                     value={draft.kind}
                     onChange={(event) => {
                        onChange({
                           ...draft,
                           kind: event.target.value as 'setting' | 'secret',
                        })
                     }}
                  >
                     <option value="setting">{t('kindSetting')}</option>
                     <option value="secret">{t('kindSecret')}</option>
                  </SelectField>
               </label>
            ) : null}

            <label className="block space-y-1 text-sm">
               <span>{t('fieldValue')}</span>
               <Input
                  type={
                     draft.kind === SECRET ? PASSWORD : TEXT_TYPE_DRAFT_KIND_SE
                  }
                  dir="ltr"
                  autoComplete="off"
                  value={draft.value}
                  onChange={(event) => {
                     onChange({ ...draft, value: event.target.value })
                  }}
               />
               {draft.kind === SECRET ? (
                  <span className="block text-xs text-muted-foreground">
                     {t('fieldValueSecretHint')}
                  </span>
               ) : null}
            </label>

            <div className="flex justify-end gap-2 border-t pt-3">
               <Button type="button" variant="ghost" onClick={onCancel}>
                  {commonT(CANCEL)}
               </Button>
               <Button type="submit" disabled={busy}>
                  {busy ? commonT(SAVING) : commonT(SAVE_CHANGES)}
               </Button>
            </div>
         </form>
      </div>
   )
}
