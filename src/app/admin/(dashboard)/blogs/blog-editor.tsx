'use client'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { MediaField } from '@/components/admin/shared/media-field'
import { Badge } from '@/components/admin/ui/badge'
import { Button } from '@/components/admin/ui/button'
import {
   Select,
   SelectContent,
   SelectItem,
   SelectTrigger,
   SelectValue,
} from '@/components/admin/ui/select'
import { ButtonBase } from '@/components/ui/button-base'
import { ControlInput } from '@/components/ui/control-input'
import { ControlTextarea } from '@/components/ui/control-textarea'
import { useUnsavedChangesGuard } from '@/hooks/use-unsaved-changes'
import {
   FETCH_CACHE_NO_STORE,
   MESSAGE_NAMESPACE,
   PERSIAN_FORMAT_LOCALE,
} from '@/lib/runtime-contracts'
import { slugify } from '@/lib/slugify'
import { TEHRAN_TIME_ZONE } from '@/lib/tehran-time'
import {
   BoldIcon,
   Heading2Icon,
   ItalicIcon,
   Link2Icon,
   ListIcon,
   QuoteIcon,
   XIcon,
} from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useRouter } from 'next/navigation'
import {
   type KeyboardEvent,
   type SyntheticEvent,
   useId,
   useRef,
   useState,
} from 'react'

import {
   BlogMarkdownPreview,
   type MarkdownAction,
   applyMarkdown,
   countWords,
   readingMinutes,
} from './blog-markdown'

const API_ADMIN_BLOGS = '/api/admin/blogs' as const
const ADMIN_BLOGS = '/admin/blogs' as const
const HTTP_PATCH_METHOD = 'PATCH' as const
const HTTP_POST_METHOD = 'POST' as const
const HTTP_DELETE_METHOD = 'DELETE' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const BLOG_SLUG_TAKEN = 'BLOG_SLUG_TAKEN' as const
const INVALID_BLOG = 'INVALID_BLOG' as const
const TITLE = 'title' as const
const SLUG = 'slug' as const
const IMAGE = 'image' as const
const DESCRIPTION = 'description' as const
const CONTENT = 'content' as const
const CATEGORIES = 'categories' as const
const KEYWORDS = 'keywords' as const
const AUTHOR_ID = 'authorId' as const
const WRITE_TAB = 'write' as const
const PREVIEW_TAB = 'preview' as const
const ENTER_KEY = 'Enter' as const
const BACKSPACE_KEY = 'Backspace' as const
const MAX_CATEGORIES = 20
const MAX_KEYWORDS = 30
const MAX_CHIP_LENGTH = 80
const MINUTES_MS = 60_000
const LOCAL_INPUT_LENGTH = 16

export interface BlogEditorValues {
   slug: string
   title: string
   image: string
   description: string
   content: string
   categories: string[]
   keywords: string[]
   authorId: string
   isPublished: boolean
   publishedAt: string | null
}

export interface BlogAuthorOption {
   id: string
   name: string | null
   email: string
}

function toLocalInput(value: string | null) {
   if (!value) return ''
   const date = new Date(value)
   return new Date(date.getTime() - date.getTimezoneOffset() * MINUTES_MS)
      .toISOString()
      .slice(0, LOCAL_INPUT_LENGTH)
}

/**
 * Chip input for categories and keywords.
 *
 * The old editor edited these as one-item-per-line textareas whose
 * controlled value was re-trimmed on every keystroke, so typing
 * «راهنمای خرید» lost the space the moment it was typed and the words
 * fused into «راهنمایخرید». Here the draft is local state that is never
 * rewritten while typing; an entry is committed whole on Enter, comma
 * or blur, with only its outer whitespace trimmed.
 */
function ChipInput({
   label,
   values,
   onChange,
   placeholder,
   hint,
   maxItems,
}: Readonly<{
   label: string
   values: string[]
   onChange: (values: string[]) => void
   placeholder: string
   hint: string
   maxItems: number
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminBlogs)
   const inputId = useId()
   const [draft, setDraft] = useState('')

   function commit(raw: string) {
      setDraft('')
      /* A pasted list («الف، ب، ج») commits as separate chips, not one
         keyword containing Persian commas. */
      const items = raw
         .split(/[,،؛;\n\r]+/)
         .map((part) => part.trim().slice(0, MAX_CHIP_LENGTH))
         .filter((item) => item && !values.includes(item))
      const next = [...values, ...items].slice(0, maxItems)
      if (next.length === values.length) return
      onChange(next)
   }

   function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
      if ([ENTER_KEY, ',', '،'].includes(event.key)) {
         event.preventDefault()
         commit(draft)
      } else if (
         event.key === BACKSPACE_KEY &&
         draft === '' &&
         values.length > 0
      ) {
         onChange(values.slice(0, -1))
      }
   }

   return (
      <div className="space-y-1.5">
         <label htmlFor={inputId} className="text-sm font-medium">
            {label}
         </label>
         <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/60 px-2 py-1.5 transition-colors focus-within:bg-muted">
            {values.map((item) => (
               <span
                  key={item}
                  className="inline-flex items-center gap-1 rounded-full bg-accent py-0.5 pe-1 ps-3 text-sm text-accent-foreground"
               >
                  {item}
                  <ButtonBase
                     type="button"
                     aria-label={t('removeChip', { item })}
                     className="grid h-7 w-7 place-items-center rounded-full hover:bg-background/60"
                     onClick={() => {
                        onChange(values.filter((value) => value !== item))
                     }}
                  >
                     <XIcon className="h-3.5 w-3.5" aria-hidden />
                  </ButtonBase>
               </span>
            ))}
            <ControlInput
               id={inputId}
               value={draft}
               placeholder={placeholder}
               className="h-10 min-w-32 flex-1 border-transparent bg-transparent px-1 text-sm shadow-none outline-none placeholder:text-muted-foreground focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-0"
               onChange={(event) => {
                  setDraft(event.target.value)
               }}
               onKeyDown={handleKeyDown}
               onBlur={() => {
                  commit(draft)
               }}
            />
         </div>
         <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
   )
}

function SidebarCard({
   title,
   children,
}: Readonly<{ title: string; children: React.ReactNode }>) {
   return (
      <section className="space-y-4 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
         <h2 className="text-sm font-bold">{title}</h2>
         {children}
      </section>
   )
}

/**
 * The blog writing screen.
 *
 * A writing column (title, excerpt, body with a markdown toolbar and a
 * safe preview) beside a sidebar of publish/cover/taxonomy/slug cards,
 * collapsing to one column on mobile. Inputs follow the owner's stated
 * preference: no border or ring emphasis — a distinct token background
 * carries the focus state. Draft and publish are explicit actions in a
 * sticky bar instead of a checkbox whose effect only appeared at save.
 */
// eslint-disable-next-line sonarjs/cognitive-complexity -- one writing screen: title, body, sidebar cards and the sticky action bar share the same draft state
export function BlogEditor({
   initial,
   authors,
   defaultAuthorId,
}: Readonly<{
   initial: BlogEditorValues | null
   authors: BlogAuthorOption[]
   /* The signed-in administrator's own author row, preselected on a new
      post so staff publish under their own name by default. */
   defaultAuthorId?: string | null
}>) {
   const router = useRouter()
   const t = useTranslations(MESSAGE_NAMESPACE.adminBlogs)
   const [confirmDelete, setConfirmDelete] = useState(false)
   const [confirmLeave, setConfirmLeave] = useState(false)
   const [tab, setTab] = useState<typeof WRITE_TAB | typeof PREVIEW_TAB>(
      WRITE_TAB
   )
   const [values, setValues] = useState<BlogEditorValues>(
      initial ?? {
         slug: '',
         title: '',
         image: '',
         description: '',
         content: '',
         categories: [],
         keywords: [],
         authorId:
            authors.find((author) => author.id === defaultAuthorId)?.id ??
            authors[0]?.id ??
            '',
         isPublished: false,
         publishedAt: null,
      }
   )
   const [scheduledAt, setScheduledAt] = useState(
      toLocalInput(initial?.publishedAt ?? null)
   )
   const [busy, setBusy] = useState(false)
   const [error, setError] = useState('')
   const contentRef = useRef<HTMLTextAreaElement>(null)
   const editing = initial !== null

   const [snapshot, setSnapshot] = useState(() =>
      JSON.stringify({
         values,
         scheduledAt: toLocalInput(initial?.publishedAt ?? null),
      })
   )
   const [now] = useState(() => Date.now())
   const dirty = JSON.stringify({ values, scheduledAt }) !== snapshot
   useUnsavedChangesGuard(dirty && !busy, t('leaveWithoutSavingConfirm'))

   function update<K extends keyof BlogEditorValues>(
      key: K,
      value: BlogEditorValues[K]
   ) {
      setValues((current) => ({ ...current, [key]: value }))
   }

   /* A draft needs only a title and an author; cover, excerpt and body
      gate publishing, not saving. The checklist says which is which so
      a missing cover never reads as "you cannot save at all". */
   const missingForDraft = [
      values.title.trim() ? null : t('missingTitle'),
      values.authorId ? null : t('missingAuthor'),
   ].filter((field): field is string => field !== null)
   const missingForPublish = [
      ...missingForDraft,
      values.description.trim() ? null : t('missingExcerpt'),
      values.content.trim() ? null : t('missingContent'),
      values.image ? null : t('missingCover'),
   ].filter((field): field is string => field !== null)
   const canSaveDraft = missingForDraft.length === 0 && !busy
   const canPublish = missingForPublish.length === 0 && !busy
   let missingMessage = ''
   if (missingForDraft.length > 0)
      missingMessage = t('missingPrefix', {
         fields: missingForDraft.join('، '),
      })
   else if (missingForPublish.length > 0)
      missingMessage = t('missingForPublishPrefix', {
         fields: missingForPublish.join('، '),
      })

   const scheduledDate = scheduledAt ? new Date(scheduledAt) : null
   let status: { label: string; tone: 'neutral' | 'warning' | 'success' } = {
      label: t('draft'),
      tone: 'neutral',
   }
   if (values.isPublished) {
      status =
         scheduledDate && scheduledDate.getTime() > now
            ? { label: t('scheduled'), tone: 'warning' }
            : { label: t('published'), tone: 'success' }
   }

   function applyToolbar(action: MarkdownAction) {
      const textarea = contentRef.current
      if (!textarea) return
      const edit = applyMarkdown(
         values.content,
         textarea.selectionStart ?? values.content.length,
         textarea.selectionEnd ?? values.content.length,
         action
      )
      update(CONTENT, edit.content)
      requestAnimationFrame(() => {
         textarea.focus()
         textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd)
      })
   }

   async function save(isPublished: boolean) {
      if (isPublished ? !canPublish : !canSaveDraft) return
      setBusy(true)
      setError('')
      const slug = values.slug.trim() || slugify(values.title)
      let publishedAt: string | null = null
      if (scheduledAt) {
         const parsed = new Date(scheduledAt)
         if (Number.isNaN(parsed.getTime())) {
            setError(t('invalidSchedule'))
            setBusy(false)
            return
         }
         publishedAt = parsed.toISOString()
      }
      try {
         const response = await fetch(
            editing
               ? `${API_ADMIN_BLOGS}/${encodeURIComponent(initial.slug)}`
               : API_ADMIN_BLOGS,
            {
               method: editing ? HTTP_PATCH_METHOD : HTTP_POST_METHOD,
               headers: { 'content-type': JSON_CONTENT_TYPE },
               cache: FETCH_CACHE_NO_STORE,
               body: JSON.stringify({
                  ...values,
                  slug,
                  isPublished,
                  publishedAt,
               }),
            }
         )
         if (!response.ok) {
            const payload = (await response.json().catch(() => null)) as {
               message?: string
            } | null
            let message = t('saveFailed')
            if (payload?.message === BLOG_SLUG_TAKEN) message = t('slugTaken')
            else if (payload?.message === INVALID_BLOG)
               message = t('invalidPost')
            setError(message)
            return
         }
         setSnapshot(
            JSON.stringify({ values: { ...values, isPublished }, scheduledAt })
         )
         router.push(ADMIN_BLOGS)
         router.refresh()
      } catch {
         setError(t('networkFailed'))
      } finally {
         setBusy(false)
      }
   }

   async function remove() {
      if (!initial) return
      setBusy(true)
      try {
         const response = await fetch(
            `${API_ADMIN_BLOGS}/${encodeURIComponent(initial.slug)}`,
            { method: HTTP_DELETE_METHOD, cache: FETCH_CACHE_NO_STORE }
         )
         if (!response.ok) throw new Error(t('deleteFailed'))
         setSnapshot(JSON.stringify({ values, scheduledAt }))
         router.push(ADMIN_BLOGS)
         router.refresh()
      } catch {
         setError(t('deleteFailed'))
      } finally {
         setBusy(false)
      }
   }

   function leave() {
      if (dirty) setConfirmLeave(true)
      else router.push(ADMIN_BLOGS)
   }

   const toolbar: {
      action: MarkdownAction
      label: string
      icon: React.ReactNode
   }[] = [
      {
         action: 'heading',
         label: t('toolbarHeading'),
         icon: <Heading2Icon className="h-4.5 w-4.5" aria-hidden />,
      },
      {
         action: 'bold',
         label: t('toolbarBold'),
         icon: <BoldIcon className="h-4.5 w-4.5" aria-hidden />,
      },
      {
         action: 'italic',
         label: t('toolbarItalic'),
         icon: <ItalicIcon className="h-4.5 w-4.5" aria-hidden />,
      },
      {
         action: 'list',
         label: t('toolbarList'),
         icon: <ListIcon className="h-4.5 w-4.5" aria-hidden />,
      },
      {
         action: 'quote',
         label: t('toolbarQuote'),
         icon: <QuoteIcon className="h-4.5 w-4.5" aria-hidden />,
      },
      {
         action: 'link',
         label: t('toolbarLink'),
         icon: <Link2Icon className="h-4.5 w-4.5" aria-hidden />,
      },
   ]
   const words = countWords(values.content)
   const fieldClass =
      'h-11 w-full rounded-xl border-transparent bg-muted/60 px-3 text-sm shadow-none transition-colors focus-visible:border-transparent focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-0'

   return (
      <form
         onSubmit={(event: SyntheticEvent<HTMLFormElement>) => {
            event.preventDefault()
            void save(values.isPublished)
         }}
         className="mx-auto max-w-6xl space-y-4 py-4 sm:py-6"
      >
         <div className="grid items-start gap-4 lg:grid-cols-3 lg:gap-6">
            <div className="space-y-6 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-8 lg:col-span-2">
               <div className="space-y-1.5">
                  <label htmlFor="blog-title" className="text-sm font-medium">
                     {t('titleLabel')}
                  </label>
                  <ControlInput
                     id="blog-title"
                     required
                     maxLength={200}
                     placeholder={t('titlePlaceholder')}
                     className="h-auto w-full rounded-xl border-transparent bg-muted/60 px-4 py-3 text-2xl font-bold leading-10 shadow-none transition-colors placeholder:font-medium placeholder:text-muted-foreground focus-visible:border-transparent focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none focus-visible:ring-0 sm:text-3xl sm:leading-11"
                     value={values.title}
                     onChange={(event) => {
                        update(TITLE, event.target.value)
                     }}
                  />
               </div>
               <div className="space-y-1.5">
                  <label htmlFor="blog-excerpt" className="text-sm font-medium">
                     {t('descriptionLabel')}
                  </label>
                  <ControlTextarea
                     id="blog-excerpt"
                     required
                     maxLength={500}
                     placeholder={t('excerptPlaceholder')}
                     className="min-h-24 w-full resize-y rounded-xl border-transparent bg-muted/60 px-4 py-3 text-base leading-8 transition-colors placeholder:text-muted-foreground focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-0"
                     value={values.description}
                     onChange={(event) => {
                        update(DESCRIPTION, event.target.value)
                     }}
                  />
               </div>
               <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                     <label
                        htmlFor="blog-content"
                        className="text-sm font-medium"
                     >
                        {t('contentLabel')}
                     </label>
                     <div
                        role="tablist"
                        aria-label={t('editorMode')}
                        className="flex rounded-full bg-muted p-1"
                     >
                        {(
                           [
                              [WRITE_TAB, t('writeTab')],
                              [PREVIEW_TAB, t('previewTab')],
                           ] as const
                        ).map(([value, label]) => (
                           <ButtonBase
                              key={value}
                              type="button"
                              role="tab"
                              aria-selected={tab === value}
                              className={
                                 tab === value
                                    ? 'min-h-10 rounded-full bg-card px-4 text-sm font-medium shadow-sm'
                                    : 'min-h-10 rounded-full px-4 text-sm text-muted-foreground hover:text-foreground'
                              }
                              onClick={() => {
                                 setTab(value)
                              }}
                           >
                              {label}
                           </ButtonBase>
                        ))}
                     </div>
                  </div>
                  {tab === WRITE_TAB ? (
                     <>
                        <div className="flex flex-wrap gap-1 rounded-xl bg-muted/60 p-1.5">
                           {toolbar.map((item) => (
                              <ButtonBase
                                 key={item.action}
                                 type="button"
                                 aria-label={item.label}
                                 title={item.label}
                                 className="grid h-10 min-w-10 place-items-center rounded-lg px-2 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                                 onClick={() => {
                                    applyToolbar(item.action)
                                 }}
                              >
                                 {item.icon}
                              </ButtonBase>
                           ))}
                           <span className="ms-auto self-center px-2 text-xs text-muted-foreground">
                              {t('wordCount', {
                                 count: words.toLocaleString(
                                    PERSIAN_FORMAT_LOCALE
                                 ),
                              })}
                              {words > 0
                                 ? ` · ${t('readingTime', {
                                      minutes: readingMinutes(
                                         values.content
                                      ).toLocaleString(PERSIAN_FORMAT_LOCALE),
                                   })}`
                                 : ''}
                           </span>
                        </div>
                        <ControlTextarea
                           id="blog-content"
                           ref={contentRef}
                           required
                           maxLength={100_000}
                           dir="auto"
                           placeholder={t('contentPlaceholder')}
                           className="min-h-112 w-full resize-y rounded-xl border-transparent bg-muted/40 px-4 py-3 text-base leading-9 transition-colors placeholder:text-muted-foreground focus-visible:bg-muted focus-visible:outline-none focus-visible:ring-0"
                           value={values.content}
                           onChange={(event) => {
                              update(CONTENT, event.target.value)
                           }}
                        />
                     </>
                  ) : (
                     <div className="min-h-112 rounded-xl bg-muted/40 px-4 py-3">
                        {values.content.trim() ? (
                           <BlogMarkdownPreview content={values.content} />
                        ) : (
                           <p className="text-muted-foreground">
                              {t('previewEmpty')}
                           </p>
                        )}
                     </div>
                  )}
               </div>
            </div>

            <div className="space-y-4 lg:sticky lg:top-4">
               <SidebarCard title={t('publishCard')}>
                  <div className="flex items-center justify-between gap-2">
                     <span className="text-sm text-muted-foreground">
                        {t('currentStatus')}
                     </span>
                     <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <div className="space-y-1.5">
                     <label
                        htmlFor="blog-author"
                        className="text-sm font-medium"
                     >
                        {t('authorLabel')}
                     </label>
                     {/* `required` + `name` keep native form validation:
                         Radix renders its hidden select only for a named
                         control, and forbids an empty-string item, so the
                         unchosen author is the placeholder, not an option. */}
                     <Select
                        name={AUTHOR_ID}
                        required
                        value={values.authorId || undefined}
                        onValueChange={(value) => {
                           update(AUTHOR_ID, value)
                        }}
                     >
                        <SelectTrigger
                           id="blog-author"
                           className={`${fieldClass} focus:ring-0 focus:ring-offset-0`}
                        >
                           <SelectValue placeholder={t('authorPlaceholder')} />
                        </SelectTrigger>
                        <SelectContent>
                           {authors.map((author) => (
                              <SelectItem key={author.id} value={author.id}>
                                 {author.name || author.email}
                              </SelectItem>
                           ))}
                        </SelectContent>
                     </Select>
                     {authors.length === 0 ? (
                        <p className="text-sm text-destructive">
                           {t('noAuthor')}
                        </p>
                     ) : null}
                  </div>
                  <div className="space-y-1.5">
                     <label
                        htmlFor="blog-schedule"
                        className="text-sm font-medium"
                     >
                        {t('publishAtLabel')}
                     </label>
                     <ControlInput
                        id="blog-schedule"
                        type="datetime-local"
                        className={fieldClass}
                        value={scheduledAt}
                        onChange={(event) => {
                           setScheduledAt(event.target.value)
                        }}
                     />
                     {scheduledDate &&
                     !Number.isNaN(scheduledDate.getTime()) ? (
                        <p className="text-xs text-muted-foreground">
                           {t('scheduleJalali', {
                              date: new Intl.DateTimeFormat(
                                 PERSIAN_FORMAT_LOCALE,
                                 {
                                    dateStyle: 'full',
                                    timeStyle: 'short',
                                    timeZone: TEHRAN_TIME_ZONE,
                                 }
                              ).format(scheduledDate),
                           })}
                        </p>
                     ) : null}
                     <p className="text-xs text-muted-foreground">
                        {t('scheduleHint')}
                     </p>
                  </div>
                  {editing ? (
                     <Button
                        type="button"
                        variant="destructive"
                        className="min-h-11 w-full"
                        disabled={busy}
                        onClick={() => {
                           setConfirmDelete(true)
                        }}
                     >
                        {t('delete')}
                     </Button>
                  ) : null}
               </SidebarCard>

               <SidebarCard title={t('coverLabel')}>
                  <MediaField
                     value={values.image ? [values.image] : []}
                     onChange={(url) => {
                        update(IMAGE, url)
                     }}
                     onRemove={() => {
                        update(IMAGE, '')
                     }}
                  />
               </SidebarCard>

               <SidebarCard title={t('categoriesLabel')}>
                  <ChipInput
                     label={t('categoriesLabel')}
                     values={values.categories}
                     placeholder={t('categoriesPlaceholder')}
                     hint={t('chipHint')}
                     maxItems={MAX_CATEGORIES}
                     onChange={(categories) => {
                        update(CATEGORIES, categories)
                     }}
                  />
                  <ChipInput
                     label={t('keywordsLabel')}
                     values={values.keywords}
                     placeholder={t('keywordsPlaceholder')}
                     hint={t('chipHint')}
                     maxItems={MAX_KEYWORDS}
                     onChange={(keywords) => {
                        update(KEYWORDS, keywords)
                     }}
                  />
               </SidebarCard>

               <SidebarCard title={t('slugLabel')}>
                  <div className="space-y-1.5">
                     <label htmlFor="blog-slug" className="sr-only">
                        {t('slugLabel')}
                     </label>
                     <ControlInput
                        id="blog-slug"
                        maxLength={160}
                        dir="ltr"
                        className={fieldClass}
                        value={values.slug}
                        placeholder={slugify(values.title)}
                        onChange={(event) => {
                           update(SLUG, slugify(event.target.value))
                        }}
                     />
                     <p className="text-xs text-muted-foreground">
                        {t('slugHint')}
                     </p>
                     <p
                        className="break-all text-xs text-muted-foreground"
                        dir="ltr"
                     >
                        {t('slugPreview', {
                           path: `/blog/${values.slug.trim() || slugify(values.title)}`,
                        })}
                     </p>
                  </div>
               </SidebarCard>
            </div>
         </div>

         {error ? (
            <p
               role="alert"
               className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive"
            >
               {error}
            </p>
         ) : null}

         <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur sm:gap-3">
            <span className="flex items-center gap-2 text-sm text-muted-foreground">
               <span
                  aria-hidden
                  className={
                     dirty
                        ? 'h-2 w-2 rounded-full bg-warning'
                        : 'h-2 w-2 rounded-full bg-success'
                  }
               />
               {dirty ? t('unsavedChanges') : t('allSaved')}
            </span>
            {missingMessage ? (
               <span className="text-sm text-muted-foreground">
                  {missingMessage}
               </span>
            ) : null}
            <div className="ms-auto flex flex-wrap gap-2">
               <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11"
                  onClick={leave}
               >
                  {t('backShort')}
               </Button>
               <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={!canSaveDraft}
                  onClick={() => {
                     void save(false)
                  }}
               >
                  {busy ? t('saving') : t('saveDraft')}
               </Button>
               <Button
                  type="submit"
                  className="min-h-11"
                  disabled={!canPublish}
                  onClick={(event) => {
                     event.preventDefault()
                     void save(true)
                  }}
               >
                  {busy ? t('saving') : t('publish')}
               </Button>
            </div>
         </div>

         <ConfirmDialog
            open={confirmLeave}
            onOpenChange={setConfirmLeave}
            title={t('backShort')}
            description={t('leaveWithoutSavingConfirm')}
            confirmLabel={t('backShort')}
            onConfirm={() => {
               setConfirmLeave(false)
               router.push(ADMIN_BLOGS)
            }}
         />
         <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title={t('delete')}
            description={t('deleteConfirm')}
            confirmLabel={t('delete')}
            loading={busy}
            onConfirm={() => {
               setConfirmDelete(false)
               void remove()
            }}
         />
      </form>
   )
}
