'use client'

import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { AdminWizard } from '@/components/admin/shared/admin-wizard'
import { Button } from '@/components/admin/ui/button'
import { Input } from '@/components/admin/ui/input'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ControlInput } from '@/components/ui/control-input'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import { attributeErrorKey, readErrorCode } from '@/lib/admin/attribute-errors'
import { hasOptions } from '@/lib/admin/attributes'
import { ATTRIBUTE_TYPES } from '@/lib/attributes'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { Trash2Icon } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'react-hot-toast'

import {
   type OptionDraft,
   OptionEditor,
   deriveOptionValue,
} from './option-editor'

const TEXT_TYPE_TEXT = 'TEXT' as const
const NUMBER_2 = 'NUMBER' as const
const API_ADMIN_ATTRIBUTES = '/api/admin/attributes' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const HTTP_PUT_METHOD = 'PUT' as const
const ADMIN_ATTRIBUTES = '/admin/attributes' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const SCREEN_SIZE = 'screen_size' as const
const NONE = '__none__' as const

const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)

const TYPE_KEYS = {
   TEXT: 'typeTEXT',
   NUMBER: 'typeNUMBER',
   BOOLEAN: 'typeBOOLEAN',
   SINGLE_SELECT: 'typeSINGLE_SELECT',
   MULTI_SELECT: 'typeMULTI_SELECT',
   COLOR: 'typeCOLOR',
   DATE: 'typeDATE',
} as const satisfies Record<string, string>

export interface AttributeFormValue {
   id: string | null
   name: string
   key: string
   type: string
   unit: string
   groupId: string | null
   isFilterable: boolean
   isRequired: boolean
   showOnProductPage: boolean
   isActive: boolean
   /** Number of product values already stored: locks the type, forces archive. */
   usage: number
   options: OptionDraft[]
}

interface AttributeFormProps {
   initialData: AttributeFormValue | null
   groups: { id: string; name: string }[]
}

function Checkbox({
   id,
   checked,
   onChange,
   label,
   disabled,
}: Readonly<{
   id: string
   checked: boolean
   onChange: (next: boolean) => void
   label: string
   disabled?: boolean
}>) {
   return (
      <label
         htmlFor={id}
         className="flex cursor-pointer items-start gap-2.5 rounded-sm border border-border p-2.5"
      >
         <ControlInput
            id={id}
            type="checkbox"
            className="mt-0.5 size-4 accent-brand"
            checked={checked}
            disabled={disabled}
            onChange={(event) => {
               onChange(event.target.checked)
            }}
         />
         <span className="min-w-0 block text-xs font-medium text-foreground">
            {label}
         </span>
      </label>
   )
}

function ReviewRow({
   label,
   value,
}: Readonly<{ label: string; value: string }>) {
   return (
      <div className="min-w-0">
         <dt className="text-xs text-muted-foreground">{label}</dt>
         <dd className="truncate text-sm font-medium">{value}</dd>
      </div>
   )
}

/**
 * Create/edit form for one attribute definition.
 *
 * Two rules shape it. The **key** is immutable once created — it is the
 * identifier the storefront and any export use — so the field exists only in
 * create mode. The **type** is immutable once values exist: stored values live
 * in type-specific columns and a change would strand them, so the select is
 * disabled and the reason is printed under it rather than discovered as a 409.
 */
export function AttributeForm({
   initialData,
   groups,
}: Readonly<AttributeFormProps>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminAttributes)
   const wizardT = useTranslations(MESSAGE_NAMESPACE.adminWizard)
   const commonT = useTranslations(MESSAGE_NAMESPACE.common)
   const router = useRouter()

   const [form, setForm] = useState<AttributeFormValue>(
      initialData ?? {
         id: null,
         name: '',
         key: '',
         type: TEXT_TYPE_TEXT,
         unit: '',
         groupId: null,
         isFilterable: false,
         isRequired: false,
         showOnProductPage: true,
         isActive: true,
         usage: 0,
         options: [],
      }
   )
   const [saving, setSaving] = useState(false)
   const [deleteOpen, setDeleteOpen] = useState(false)
   const [initialSnapshot] = useState(() => JSON.stringify(form))

   useUnsavedChangesGuard(
      JSON.stringify(form) !== initialSnapshot && !saving,
      commonT('unsavedChanges')
   )

   const isEdit = form.id !== null
   const typeLocked = form.usage > 0
   const showOptions = hasOptions(form.type)
   const showUnit = form.type === NUMBER_2
   const groupName =
      groups.find((group) => group.id === form.groupId)?.name ?? t('groupNone')

   const patch = (values: Partial<AttributeFormValue>) => {
      setForm((current) => ({ ...current, ...values }))
   }

   const save = async () => {
      setSaving(true)
      try {
         const payload = {
            name: form.name,
            type: form.type,
            unit: showUnit ? form.unit || null : null,
            groupId: form.groupId,
            isFilterable: form.isFilterable,
            isRequired: form.isRequired,
            showOnProductPage: form.showOnProductPage,
         }

         const formatApiAdminAttributesStringFormId = () => {
            const formatted =
               `/api/admin/attributes/${String(form.id)}` as const
            return formatted
         }
         const response = await fetch(
            isEdit
               ? formatApiAdminAttributesStringFormId()
               : API_ADMIN_ATTRIBUTES,
            {
               method: isEdit ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
               headers: { 'Content-Type': JSON_CONTENT_TYPE },
               body: JSON.stringify(payload),
               cache: FETCH_CACHE_NO_STORE,
            }
         )

         if (!response.ok) {
            const code = await readErrorCode(response)
            toast.error(t(attributeErrorKey(code)))

            return
         }

         const saved: { id: string } = await response.json()

         /* Options are their own endpoint: the create payload would accept
            them, but sending them here as well would make this one save two
            writes that can disagree. One list, one transaction. */
         if (showOptions) {
            const formatApiAdminAttributesSavedIdOptions = () => {
               const formatted =
                  `/api/admin/attributes/${saved.id}/options` as const
               return formatted
            }
            const optionsResponse = await fetch(
               formatApiAdminAttributesSavedIdOptions(),
               {
                  method: HTTP_PUT_METHOD,
                  headers: { 'Content-Type': JSON_CONTENT_TYPE },
                  body: JSON.stringify({
                     options: form.options
                        .filter(
                           (option) =>
                              option.label.trim() && option.value.trim()
                        )
                        .map((option) => ({
                           id: option.id,
                           label: option.label.trim(),
                           value: option.value.trim(),
                           colorCode: option.colorCode,
                        })),
                  }),
                  cache: FETCH_CACHE_NO_STORE,
               }
            )

            if (!optionsResponse.ok) {
               const code = await readErrorCode(optionsResponse)
               toast.error(t(attributeErrorKey(code)))

               return
            }
         }

         toast.success(isEdit ? t('updatedToast') : t('createdToast'))
         router.refresh()
         router.push(ADMIN_ATTRIBUTES)
      } catch {
         toast.error(t('errGeneric'))
      } finally {
         setSaving(false)
      }
   }

   const remove = async () => {
      setSaving(true)
      try {
         const formatApiAdminAttributesStringFormId =
            `/api/admin/attributes/${String(form.id)}` as const
         const response = await fetch(formatApiAdminAttributesStringFormId, {
            method: HTTP_DELETE_METHOD,
            cache: FETCH_CACHE_NO_STORE,
         })

         if (!response.ok) {
            const code = await readErrorCode(response)
            toast.error(t(attributeErrorKey(code)))

            return
         }

         const body: { archived?: boolean } = await response.json()

         /* The API decides between deleting and archiving: an attribute that
            products reference is retired, not removed, so their spec tables
            keep their rows. Saying which one happened is the whole point of
            reading the body. */
         toast.success(body.archived ? t('archivedToast') : t('deletedToast'))
         router.refresh()
         router.push(ADMIN_ATTRIBUTES)
      } catch {
         toast.error(t('errGeneric'))
      } finally {
         setSaving(false)
      }
   }

   let submitLabel = t('createAction')
   if (isEdit) submitLabel = t('saveAction')
   if (saving) submitLabel = commonT('saving')

   return (
      <div className="space-y-4">
         <div className="flex flex-wrap items-center justify-between gap-2">
            <Button
               type="button"
               variant="outline"
               disabled={saving}
               onClick={() => {
                  router.push(ADMIN_ATTRIBUTES)
               }}
            >
               {t('backToAttributes')}
            </Button>
            {isEdit ? (
               <Button
                  type="button"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  disabled={saving}
                  onClick={() => {
                     setDeleteOpen(true)
                  }}
               >
                  <Trash2Icon className="me-2 size-4" aria-hidden="true" />
                  {t('actionsDelete')}
               </Button>
            ) : null}
         </div>
         <form
            onSubmit={(event) => {
               event.preventDefault()
               void save()
            }}
         >
            <AdminWizard
               editMode={isEdit}
               loading={saving}
               submitLabel={submitLabel}
               steps={[
                  {
                     id: 'identity',
                     label: wizardT('identity'),
                     validate: () => {
                        if (form.name.trim().length >= 2) return true
                        toast.error(t('errInvalidAttribute'))
                        return false
                     },
                     hasError: form.name.trim().length < 2,
                     content: (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                           <label className="block">
                              <span className="mb-1.5 block text-xs font-medium text-foreground">
                                 {t('nameLabel')}
                              </span>
                              <Input
                                 value={form.name}
                                 maxLength={100}
                                 placeholder={t('namePlaceholder')}
                                 onChange={(event) => {
                                    patch({ name: event.target.value })
                                 }}
                              />
                              <span className="mt-1 block text-2xs text-muted-foreground">
                                 {t('nameHint')}
                              </span>
                           </label>

                           <label className="block">
                              <span className="mb-1.5 block text-xs font-medium text-foreground">
                                 {t('keyLabel')}
                              </span>
                              <Input
                                 dir="ltr"
                                 value={form.key}
                                 maxLength={60}
                                 disabled={isEdit}
                                 placeholder={
                                    deriveOptionValue(form.name) || SCREEN_SIZE
                                 }
                                 onChange={(event) => {
                                    patch({ key: event.target.value })
                                 }}
                              />
                              <span className="mt-1 block text-2xs text-muted-foreground">
                                 {t('keyHint')}
                              </span>
                           </label>

                           <label className="block">
                              <span className="mb-1.5 block text-xs font-medium text-foreground">
                                 {t('typeLabel')}
                              </span>
                              <Select
                                 value={form.type}
                                 disabled={typeLocked}
                                 onValueChange={(value) => {
                                    patch({ type: value })
                                 }}
                              >
                                 <SelectTrigger>
                                    <SelectValue />
                                 </SelectTrigger>
                                 <SelectContent>
                                    {ATTRIBUTE_TYPES.map((type) => (
                                       <SelectItem key={type} value={type}>
                                          {t(TYPE_KEYS[type])}
                                       </SelectItem>
                                    ))}
                                 </SelectContent>
                              </Select>
                              <span className="mt-1 block text-2xs text-muted-foreground">
                                 {typeLocked
                                    ? t('typeLockedHint', {
                                         count: nf.format(form.usage),
                                      })
                                    : t('typeHint')}
                              </span>
                           </label>

                           <label className="block">
                              <span className="mb-1.5 block text-xs font-medium text-foreground">
                                 {t('groupLabel')}
                              </span>
                              <Select
                                 value={form.groupId ?? NONE}
                                 onValueChange={(value) => {
                                    patch({
                                       groupId: value === NONE ? null : value,
                                    })
                                 }}
                              >
                                 <SelectTrigger>
                                    <SelectValue />
                                 </SelectTrigger>
                                 <SelectContent>
                                    <SelectItem value="__none__">
                                       {t('groupNone')}
                                    </SelectItem>
                                    {groups.map((group) => (
                                       <SelectItem
                                          key={group.id}
                                          value={group.id}
                                       >
                                          {group.name}
                                       </SelectItem>
                                    ))}
                                 </SelectContent>
                              </Select>
                              <span className="mt-1 block text-2xs text-muted-foreground">
                                 {t('groupHint')}
                              </span>
                           </label>

                           {showUnit ? (
                              <label className="block">
                                 <span className="mb-1.5 block text-xs font-medium text-foreground">
                                    {t('unitLabel')}
                                 </span>
                                 <Input
                                    value={form.unit}
                                    maxLength={30}
                                    placeholder={t('unitPlaceholder')}
                                    onChange={(event) => {
                                       patch({ unit: event.target.value })
                                    }}
                                 />
                                 <span className="mt-1 block text-2xs text-muted-foreground">
                                    {t('unitHint')}
                                 </span>
                              </label>
                           ) : null}
                        </div>
                     ),
                  },
                  {
                     id: 'values',
                     label: showOptions
                        ? wizardT('values')
                        : wizardT('settings'),
                     content: (
                        <div className="grid grid-cols-1 gap-4">
                           <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <Checkbox
                                 id="attr-filterable"
                                 checked={form.isFilterable}
                                 onChange={(isFilterable) => {
                                    patch({ isFilterable })
                                 }}
                                 label={t('isFilterableLabel')}
                              />
                              <Checkbox
                                 id="attr-required"
                                 checked={form.isRequired}
                                 onChange={(isRequired) => {
                                    patch({ isRequired })
                                 }}
                                 label={t('isRequiredLabel')}
                              />
                              <Checkbox
                                 id="attr-visible"
                                 checked={form.showOnProductPage}
                                 onChange={(showOnProductPage) => {
                                    patch({ showOnProductPage })
                                 }}
                                 label={t('showOnProductPageLabel')}
                              />
                           </div>
                           {showOptions ? (
                              <div>
                                 <OptionEditor
                                    options={form.options}
                                    attributeType={form.type}
                                    onChange={(options) => {
                                       patch({ options })
                                    }}
                                 />
                              </div>
                           ) : null}
                        </div>
                     ),
                  },
                  {
                     id: 'review',
                     label: wizardT('review'),
                     content: (
                        <div className="grid grid-cols-1 gap-4">
                           <p className="text-sm text-muted-foreground">
                              {wizardT('checkBeforeSave')}
                           </p>
                           <dl className="grid grid-cols-1 gap-4 rounded-2xl bg-muted/50 p-4 sm:grid-cols-2">
                              <ReviewRow
                                 label={t('nameLabel')}
                                 value={form.name}
                              />
                              <ReviewRow
                                 label={t('keyLabel')}
                                 value={
                                    form.key ||
                                    deriveOptionValue(form.name) ||
                                    '—'
                                 }
                              />
                              <ReviewRow
                                 label={t('typeLabel')}
                                 value={t(
                                    TYPE_KEYS[
                                       form.type as keyof typeof TYPE_KEYS
                                    ]
                                 )}
                              />
                              <ReviewRow
                                 label={t('groupLabel')}
                                 value={groupName}
                              />
                              {showUnit ? (
                                 <ReviewRow
                                    label={t('unitLabel')}
                                    value={form.unit || '—'}
                                 />
                              ) : null}
                              <ReviewRow
                                 label={t('isFilterableLabel')}
                                 value={form.isFilterable ? '✓' : '—'}
                              />
                              <ReviewRow
                                 label={t('isRequiredLabel')}
                                 value={form.isRequired ? '✓' : '—'}
                              />
                              <ReviewRow
                                 label={t('showOnProductPageLabel')}
                                 value={form.showOnProductPage ? '✓' : '—'}
                              />
                              {showOptions ? (
                                 <ReviewRow
                                    label={t('optionsLabel')}
                                    value={
                                       form.options
                                          .map((option) => option.label.trim())
                                          .filter(Boolean)
                                          .join('، ') || '—'
                                    }
                                 />
                              ) : null}
                           </dl>
                        </div>
                     ),
                  },
               ]}
            />
         </form>

         <ConfirmDialog
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            title={t('deleteTitle')}
            description={
               form.usage > 0
                  ? t('deleteArchiveDescription', {
                       count: nf.format(form.usage),
                    })
                  : t('deleteDescription')
            }
            confirmLabel={t('actionsDelete')}
            onConfirm={() => void remove()}
            loading={saving}
         />
      </div>
   )
}
