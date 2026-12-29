'use client'

import { MediaField } from '@/components/admin/shared/media-field'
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
import {
   type ContentDocument,
   type ContentIconName,
   type ContentMenuItem,
   type ContentRegion,
   type EditablePage,
   type EditablePageId,
   type FooterGroup,
   type StorefrontContent,
   visibleMenu,
} from '@/lib/content-schema'
import { CONTENT_TABS, type ContentTab, contentTab } from '@/lib/content-tabs'
import { MESSAGE_NAMESPACE } from '@/lib/runtime-contracts'
import { PERSIAN_SEGMENTER_LOCALE } from '@/lib/storefront-constants'
import type messages from '@/message/fa.json'
import hardcodeMessages from '@/message/fa.json'
import { Search } from 'lucide-react'
import {
   createTranslator as createRuntimeTranslator,
   useTranslations,
} from 'next-intl'
import { useEffect, useState } from 'react'

import { ContentIcon } from './content-icon'
import { ContentPreview } from './content-preview'
import { EditablePagesEditor } from './editable-pages-editor'
import { HomeSectionsEditor } from './home-sections-editor'
import { IconPicker } from './icon-picker'
import { LinkPicker } from './link-picker'

const RETURN_NEW_DATE_DATE_GET__60000 = 60_000
const SLICE_16 = 16
const ID_CUSTOM_CRYPTO_RANDOM_U_8 = 8
const ROOT_PATH = '/' as const
const NONE = 'none' as const
const LINK = 'link' as const
const ANNOUNCEMENT = 'announcement' as const
const STRING_NEW_URLSEARCH_PARAMS_GLOB = 'tab' as const
const POPSTATE = 'popstate' as const
const API_ADMIN_SETTINGS_CONTENT = '/api/admin/settings/content' as const
const HTTP_PUT_METHOD = 'PUT' as const
const JSON_CONTENT_TYPE = 'application/json' as const
const DEFAULT = 'default' as const
const OUTLINE = 'outline' as const
const PAGE = 'page' as const
const FOOTER = 'footer' as const
const MENUS = 'menus' as const
const DISABLED_C_FOOTER_GROUPS__6 = 6
const AUTO = '__auto__' as const
const HOME = 'home' as const
const PAGES = 'pages' as const
const CONTACT = 'contact' as const
const EMAIL = 'email' as const
const PHONE = 'phone' as const
const HOURS = 'hours' as const
const ADDRESS = 'address' as const
const STRING_DIR_KEY_EMAIL = 'ltr' as const
const STRING_DIR_KEY_EMAIL_2 = 'rtl' as const
const HTTPS = 'https://' as const

const RUNTIME_MESSAGE_NAMESPACE =
   'hardcodeMigration.components_content_content_settings_form' as const
const runtimeT = createRuntimeTranslator({
   locale: PERSIAN_SEGMENTER_LOCALE,
   messages: hardcodeMessages,
   namespace: RUNTIME_MESSAGE_NAMESPACE,
})

const tabNames: Record<ContentTab, keyof typeof messages.adminSettings> = {
   announcement: 'tabAnnouncement',
   menus: 'tabMenus',
   footer: 'tabFooter',
   pages: 'tabPages',
   home: 'tabHome',
   contact: 'tabContact',
}

const tabSearchTerms: Record<ContentTab, string[]> = {
   announcement: [
      'اعلان',
      'اطلاعیه',
      'پیام',
      'بنر',
      'اپ',
      'اپلیکیشن',
      'نصب',
      'announcement',
      'app',
   ],
   menus: ['منو', 'سربرگ', 'کشویی', 'ناوبری', 'menu', 'navigation'],
   footer: ['فوتر', 'پابرگ', 'پیوند', 'گروه', 'footer'],
   pages: ['صفحه', 'متن', 'درباره', 'قوانین', 'پرسش', 'html', 'mdx', 'pages'],
   home: ['خانه', 'صفحه اصلی', 'بخش', 'سکشن', 'home', 'homepage'],
   contact: [
      'تماس',
      'تلفن',
      'ایمیل',
      'اینستاگرام',
      'شبکه اجتماعی',
      'نشانی',
      'instagram',
      'email',
      'phone',
      'social',
      'contact',
      'address',
   ],
}

function mergeTabDocument(
   target: ContentDocument,
   source: ContentDocument,
   tab: ContentTab
): ContentDocument {
   const content = { ...target.content }
   switch (tab) {
      case ANNOUNCEMENT: {
         content.announcement = source.content.announcement
         content.appBanner = source.content.appBanner
         break
      }
      case MENUS: {
         content.menus = {
            ...content.menus,
            header: source.content.menus.header,
            drawer: source.content.menus.drawer,
            bottom: source.content.menus.bottom,
         }
         break
      }
      case FOOTER: {
         content.menus = {
            ...content.menus,
            footer: source.content.menus.footer,
         }
         content.footerGroups = source.content.footerGroups
         break
      }
      case PAGES: {
         content.pages = source.content.pages
         break
      }
      case HOME: {
         content.homepage = source.content.homepage
         break
      }
      case CONTACT: {
         content.contact = source.content.contact
         content.socials = source.content.socials
         content.trust = source.content.trust
         break
      }
   }
   return { ...target, content }
}

const menuLimits: Record<ContentRegion, number> = {
   header: 30,
   drawer: 30,
   bottom: 6,
   footer: 60,
}
const regionNames: Record<ContentRegion, string> = {
   header: runtimeT('headerLine54'),
   drawer: runtimeT('drawerLine55'),
   bottom: runtimeT('bottomLine56'),
   footer: runtimeT('footerLine57'),
}

function dateTimeLocal(value: string | null) {
   if (!value) return ''
   const date = new Date(value)
   return new Date(
      date.getTime() -
         date.getTimezoneOffset() * RETURN_NEW_DATE_DATE_GET__60000
   )
      .toISOString()
      .slice(0, SLICE_16)
}
function newItem(i: number, group = ''): ContentMenuItem {
   const formatCustomLine107 =
      `custom-${crypto.randomUUID().slice(0, ID_CUSTOM_CRYPTO_RANDOM_U_8)}` as const
   return {
      id: formatCustomLine107,
      label: runtimeT('labelLine70'),
      href: ROOT_PATH,
      icon: NONE,
      visible: true,
      sortOrder: i,
      group,
      action: LINK,
   }
}
export function ContentSettingsForm({
   initialDocument,
   pageDefaults = {},
   initialTab = ANNOUNCEMENT,
}: Readonly<{
   initialDocument: ContentDocument
   categories?: { id: string; title: string }[]
   pageDefaults?: Partial<Record<EditablePageId, EditablePage>>
   initialTab?: ContentTab
}>) {
   const t = useTranslations(MESSAGE_NAMESPACE.adminSettings)
   const [tab, setTab] = useState<ContentTab>(initialTab)
   const [document, setDocument] = useState(initialDocument)
   const [saved, setSaved] = useState(initialDocument)
   const [search, setSearch] = useState('')
   const dirty = JSON.stringify(document) !== JSON.stringify(saved)
   const dirtyForTab =
      JSON.stringify(mergeTabDocument(saved, document, tab)) !==
      JSON.stringify(saved)
   const tabsMatching = (raw: string): ContentTab[] => {
      const normalized = raw.trim().toLocaleLowerCase('fa')
      if (!normalized) return [...CONTENT_TABS]
      return CONTENT_TABS.filter((candidate) =>
         [t(tabNames[candidate]), ...tabSearchTerms[candidate]]
            .join(' ')
            .toLocaleLowerCase('fa')
            .includes(normalized)
      )
   }
   const visibleTabs = tabsMatching(search)
   useEffect(() => {
      const onBack = () => {
         setTab(
            contentTab(
               new URLSearchParams(globalThis.location.search).get(
                  STRING_NEW_URLSEARCH_PARAMS_GLOB
               )
            )
         )
      }
      globalThis.addEventListener(POPSTATE, onBack)
      return () => {
         globalThis.removeEventListener(POPSTATE, onBack)
      }
   }, [])
   useUnsavedChangesGuard(dirty, t('leaveWithoutSavingConfirm'))
   const selectTab = (next: ContentTab) => {
      const url = new URL(globalThis.location.href)
      url.searchParams.set(STRING_NEW_URLSEARCH_PARAMS_GLOB, next)
      globalThis.history.pushState(null, '', url)
      setTab(next)
   }
   /* Searching jumps to the matching section instead of only filtering the
      chips while the form below stays on the previous tab. */
   const onSearchChange = (value: string) => {
      setSearch(value)
      const matches = tabsMatching(value)
      if (matches.length > 0 && !matches.includes(tab)) selectTab(matches[0])
   }
   const [busy, setBusy] = useState(false)
   const [notice, setNotice] = useState('')
   const patchContent = (patch: Partial<StorefrontContent>) => {
      setDocument((d) => ({ ...d, content: { ...d.content, ...patch } }))
   }
   const updateItem = (
      region: ContentRegion,
      id: string,
      patch: Partial<ContentMenuItem>
   ) => {
      patchContent({
         menus: {
            ...document.content.menus,
            [region]: document.content.menus[region].map((x) =>
               x.id === id ? { ...x, ...patch } : x
            ),
         },
      })
   }
   const move = (region: ContentRegion, index: number, direction: -1 | 1) => {
      const items = [...document.content.menus[region]]
      const next = index + direction
      if (next < 0 || next >= items.length) return
      const moved = items[index]
      items[index] = items[next]
      items[next] = moved
      patchContent({
         menus: {
            ...document.content.menus,
            [region]: items.map((x, i) => ({ ...x, sortOrder: i })),
         },
      })
   }
   const updateFooterGroup = (id: string, patch: Partial<FooterGroup>) => {
      const current = document.content.footerGroups.find(
         (group) => group.id === id
      )
      patchContent({
         ...(patch.title !== undefined &&
         current &&
         patch.title !== current.title
            ? {
                 menus: {
                    ...document.content.menus,
                    footer: document.content.menus.footer.map((item) =>
                       item.group === current.title
                          ? { ...item, group: id }
                          : item
                    ),
                 },
              }
            : {}),
         footerGroups: document.content.footerGroups.map((group) =>
            group.id === id ? { ...group, ...patch } : group
         ),
      })
   }
   const moveFooterGroup = (index: number, direction: -1 | 1) => {
      const groups = document.content.footerGroups.toSorted(
         (a, b) => a.sortOrder - b.sortOrder
      )
      const next = index + direction
      if (next < 0 || next >= groups.length) return
      const moved = groups[index]
      groups[index] = groups[next]
      groups[next] = moved
      patchContent({
         footerGroups: groups.map((group, sortOrder) => ({
            ...group,
            sortOrder,
         })),
      })
   }
   const removeFooterGroup = (group: FooterGroup) => {
      patchContent({
         footerGroups: document.content.footerGroups.filter(
            (x) => x.id !== group.id
         ),
         menus: {
            ...document.content.menus,
            footer: document.content.menus.footer.map((item) =>
               item.group === group.id || item.group === group.title
                  ? { ...item, group: '' }
                  : item
            ),
         },
      })
   }
   const save = async () => {
      setBusy(true)
      setNotice('')
      try {
         const sectionDocument = mergeTabDocument(saved, document, tab)
         const r = await fetch(API_ADMIN_SETTINGS_CONTENT, {
            method: HTTP_PUT_METHOD,
            headers: { 'Content-Type': JSON_CONTENT_TYPE },
            body: JSON.stringify(sectionDocument),
         })
         const body = (await r.json()) as ContentDocument & { message?: string }
         if (!r.ok) throw new Error(body.message ?? runtimeT('messageLine222'))
         setSaved((current) => ({
            ...mergeTabDocument(current, body, tab),
            revision: body.revision,
         }))
         setDocument((current) => ({
            ...mergeTabDocument(current, body, tab),
            revision: body.revision,
         }))
         setNotice(t('sectionSaved'))
      } catch (error) {
         setNotice(
            error instanceof Error
               ? runtimeT('formatLine229', { value0: error.message })
               : runtimeT('messageLine230')
         )
      } finally {
         setBusy(false)
      }
   }
   const c = document.content
   return (
      <div className="scroll-pb-24 space-y-6 pb-24">
         <div className="relative block max-w-xl">
            <label htmlFor="content-section-search" className="sr-only">
               {t('contentSearchLabel')}
            </label>
            <Search
               className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
               aria-hidden
            />
            <Input
               id="content-section-search"
               type="search"
               value={search}
               onChange={(event) => {
                  onSearchChange(event.target.value)
               }}
               placeholder={t('contentSearchPlaceholder')}
               className="pe-9"
            />
         </div>
         <nav
            aria-label={t('contentTabsAria')}
            className="flex gap-2 overflow-x-auto pb-2"
         >
            {visibleTabs.map((next) => (
               <Button
                  key={next}
                  type="button"
                  variant={tab === next ? DEFAULT : OUTLINE}
                  aria-current={tab === next ? PAGE : undefined}
                  onClick={() => {
                     selectTab(next)
                  }}
                  className={
                     search.trim()
                        ? 'shrink-0 ring-2 ring-primary/40'
                        : 'shrink-0'
                  }
               >
                  {t(tabNames[next])}
                  {JSON.stringify(mergeTabDocument(saved, document, next)) ===
                  JSON.stringify(saved) ? null : (
                     <span
                        className="ms-1 size-1.5 rounded-full bg-primary"
                        aria-hidden
                     />
                  )}
               </Button>
            ))}
            {visibleTabs.length === 0 ? (
               <p className="px-1 text-sm text-muted-foreground" role="status">
                  {t('contentSearchEmpty')}
               </p>
            ) : null}
         </nav>
         {tab === ANNOUNCEMENT && (
            <section className="space-y-4 rounded-xl border bg-card p-5">
               <h2 className="text-lg font-bold">{runtimeT('textLine260')}</h2>
               <label className="flex flex-wrap items-center gap-2">
                  <ControlInput
                     type="checkbox"
                     checked={c.announcement.enabled}
                     onChange={(e) => {
                        patchContent({
                           announcement: {
                              ...c.announcement,
                              enabled: e.target.checked,
                           },
                        })
                     }}
                  />
                  {runtimeT('textLine273')}
               </label>
               <label className="block">
                  {runtimeT('textLine276')}
                  <ControlInput
                     className="mt-1 w-full rounded-lg border bg-background p-2"
                     maxLength={300}
                     value={c.announcement.text}
                     onChange={(e) => {
                        patchContent({
                           announcement: {
                              ...c.announcement,
                              text: e.target.value,
                           },
                        })
                     }}
                  />
               </label>
               <LinkPicker
                  value={c.announcement.href}
                  onChange={(href) => {
                     patchContent({ announcement: { ...c.announcement, href } })
                  }}
               />
               <div className="grid gap-3 sm:grid-cols-2">
                  <label>
                     {runtimeT('textLine299')}
                     <ControlInput
                        type="datetime-local"
                        className="mt-1 block rounded-lg border bg-background p-2"
                        value={dateTimeLocal(c.announcement.startsAt)}
                        onChange={(e) => {
                           patchContent({
                              announcement: {
                                 ...c.announcement,
                                 startsAt: e.target.value
                                    ? new Date(e.target.value).toISOString()
                                    : null,
                              },
                           })
                        }}
                     />
                  </label>
                  <label>
                     {runtimeT('textLine317')}
                     <ControlInput
                        type="datetime-local"
                        className="mt-1 block rounded-lg border bg-background p-2"
                        value={dateTimeLocal(c.announcement.endsAt)}
                        onChange={(e) => {
                           patchContent({
                              announcement: {
                                 ...c.announcement,
                                 endsAt: e.target.value
                                    ? new Date(e.target.value).toISOString()
                                    : null,
                              },
                           })
                        }}
                     />
                  </label>
               </div>
               <p className="text-xs text-muted-foreground">
                  {runtimeT('textLine336')}
               </p>
            </section>
         )}
         {tab === ANNOUNCEMENT && (
            <section className="space-y-4 rounded-xl border bg-card p-5">
               <div>
                  <h2 className="text-lg font-bold">{t('appBannerTitle')}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                     {t('appBannerDescription')}
                  </p>
               </div>
               <label className="flex flex-wrap items-center gap-2">
                  <ControlInput
                     type="checkbox"
                     checked={c.appBanner.enabled}
                     onChange={(e) => {
                        patchContent({
                           appBanner: {
                              ...c.appBanner,
                              enabled: e.target.checked,
                           },
                        })
                     }}
                  />
                  {t('appBannerEnabled')}
               </label>
               <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                     {t('appBannerHeading')}
                     <ControlInput
                        className="mt-1 w-full rounded-lg border bg-background p-2"
                        maxLength={80}
                        value={c.appBanner.title}
                        onChange={(e) => {
                           patchContent({
                              appBanner: {
                                 ...c.appBanner,
                                 title: e.target.value,
                              },
                           })
                        }}
                     />
                  </label>
                  <label className="block">
                     {t('appBannerSubtitle')}
                     <ControlInput
                        className="mt-1 w-full rounded-lg border bg-background p-2"
                        maxLength={160}
                        value={c.appBanner.subtitle}
                        onChange={(e) => {
                           patchContent({
                              appBanner: {
                                 ...c.appBanner,
                                 subtitle: e.target.value,
                              },
                           })
                        }}
                     />
                  </label>
                  <label className="block">
                     {t('appBannerAndroidUrl')}
                     <ControlInput
                        className="mt-1 w-full rounded-lg border bg-background p-2"
                        dir="ltr"
                        inputMode="url"
                        placeholder="https://"
                        value={c.appBanner.androidUrl}
                        onChange={(e) => {
                           patchContent({
                              appBanner: {
                                 ...c.appBanner,
                                 androidUrl: e.target.value,
                              },
                           })
                        }}
                     />
                  </label>
                  <label className="block">
                     {t('appBannerIosUrl')}
                     <ControlInput
                        className="mt-1 w-full rounded-lg border bg-background p-2"
                        dir="ltr"
                        inputMode="url"
                        placeholder="https://"
                        value={c.appBanner.iosUrl}
                        onChange={(e) => {
                           patchContent({
                              appBanner: {
                                 ...c.appBanner,
                                 iosUrl: e.target.value,
                              },
                           })
                        }}
                     />
                  </label>
               </div>
               <p className="text-xs text-muted-foreground">
                  {t('appBannerUrlHint')}
               </p>
            </section>
         )}
         {(Object.keys(regionNames) as ContentRegion[])
            .filter((region) => tab === (region === FOOTER ? FOOTER : MENUS))
            .map((region) => (
               <section
                  key={region}
                  className="space-y-3 rounded-xl border bg-card p-5"
               >
                  <div className="flex items-center justify-between">
                     <h2 className="text-lg font-bold">
                        {regionNames[region]}
                     </h2>
                     <Button
                        type="button"
                        variant="outline"
                        disabled={c.menus[region].length >= menuLimits[region]}
                        onClick={() => {
                           patchContent({
                              menus: {
                                 ...c.menus,
                                 [region]: [
                                    ...c.menus[region],
                                    newItem(
                                       c.menus[region].length,
                                       region === FOOTER
                                          ? (c.footerGroups.toSorted(
                                               (a, b) =>
                                                  a.sortOrder - b.sortOrder
                                            )[0]?.id ?? '')
                                          : ''
                                    ),
                                 ],
                              },
                           })
                        }}
                     >
                        {runtimeT('textLine377')}
                     </Button>
                  </div>
                  {region === FOOTER ? (
                     <div
                        className="space-y-3 rounded-lg border border-border p-3"
                        aria-label={runtimeT('aria_labelLine384')}
                     >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                           <h3 className="font-semibold">
                              {runtimeT('aria_labelLine384')}
                           </h3>
                           <Button
                              type="button"
                              variant="outline"
                              disabled={
                                 c.footerGroups.length >=
                                 DISABLED_C_FOOTER_GROUPS__6
                              }
                              onClick={() => {
                                 const formatGroupLine430 =
                                    `group-${crypto.randomUUID().slice(0, ID_CUSTOM_CRYPTO_RANDOM_U_8)}` as const
                                 patchContent({
                                    footerGroups: [
                                       ...c.footerGroups
                                          .toSorted(
                                             (a, b) => a.sortOrder - b.sortOrder
                                          )
                                          .map((group, sortOrder) => ({
                                             ...group,
                                             sortOrder,
                                          })),
                                       {
                                          id: formatGroupLine430,
                                          title: runtimeT('titleLine405'),
                                          sortOrder: c.footerGroups.length,
                                          visible: true,
                                       },
                                    ],
                                 })
                              }}
                           >
                              {runtimeT('textLine412')}
                           </Button>
                        </div>
                        {c.footerGroups
                           .toSorted((a, b) => a.sortOrder - b.sortOrder)
                           .map((group, index, ordered) => (
                              <div
                                 key={group.id}
                                 className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-2"
                              >
                                 <Input
                                    aria-label={runtimeT('formatLine424', {
                                       value0: index + 1,
                                    })}
                                    className="min-w-40 flex-1"
                                    maxLength={40}
                                    value={group.title}
                                    onChange={(event) => {
                                       updateFooterGroup(group.id, {
                                          title: event.target.value,
                                       })
                                    }}
                                 />
                                 <label className="flex min-h-10 items-center gap-2 text-sm">
                                    <ControlInput
                                       type="checkbox"
                                       aria-label={runtimeT('formatLine437', {
                                          value0: group.title,
                                       })}
                                       checked={group.visible}
                                       onChange={(event) => {
                                          updateFooterGroup(group.id, {
                                             visible: event.target.checked,
                                          })
                                       }}
                                    />
                                    {runtimeT('textLine444')}
                                 </label>
                                 <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={runtimeT('formatLine451', {
                                       value0: group.title,
                                    })}
                                    disabled={index === 0}
                                    onClick={() => {
                                       moveFooterGroup(index, -1)
                                    }}
                                 >
                                    {runtimeT('textLine456')}
                                 </Button>
                                 <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={runtimeT('formatLine463', {
                                       value0: group.title,
                                    })}
                                    disabled={index === ordered.length - 1}
                                    onClick={() => {
                                       moveFooterGroup(index, 1)
                                    }}
                                 >
                                    {runtimeT('textLine468')}
                                 </Button>
                                 <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    aria-label={runtimeT('formatLine475', {
                                       value0: group.title,
                                    })}
                                    disabled={c.footerGroups.length <= 1}
                                    onClick={() => {
                                       removeFooterGroup(group)
                                    }}
                                 >
                                    {runtimeT('textLine480')}
                                 </Button>
                              </div>
                           ))}
                     </div>
                  ) : null}
                  <ContentPreview content={c} region={region} />
                  {visibleMenu(c, region).length === 0 && (
                     <p className="text-sm text-muted-foreground">
                        {runtimeT('textLine489')}
                     </p>
                  )}
                  {c.menus[region].map((item, index) => (
                     <div
                        key={item.id}
                        className="grid gap-2 rounded-lg border p-3 md:grid-cols-2"
                     >
                        <ControlInput
                           aria-label={runtimeT('aria_labelLine499')}
                           className="rounded border bg-background p-2"
                           value={item.label}
                           onChange={(e) => {
                              updateItem(region, item.id, {
                                 label: e.target.value,
                              })
                           }}
                        />
                        <LinkPicker
                           label={runtimeT('labelLine509')}
                           disabled={item.action !== LINK}
                           value={item.href}
                           onChange={(href) => {
                              updateItem(region, item.id, { href })
                           }}
                        />
                        <IconPicker
                           value={item.icon}
                           onChange={(icon) => {
                              updateItem(region, item.id, { icon })
                           }}
                        />
                        {region === FOOTER ? (
                           <div className="space-y-1">
                              <Select
                                 value={
                                    c.footerGroups.find(
                                       (group) =>
                                          group.id === item.group ||
                                          group.title === item.group
                                    )?.id ?? AUTO
                                 }
                                 onValueChange={(value) => {
                                    updateItem(region, item.id, {
                                       group: value === AUTO ? '' : value,
                                    })
                                 }}
                              >
                                 <SelectTrigger
                                    aria-label={runtimeT('formatLine539', {
                                       value0: item.label,
                                    })}
                                 >
                                    <SelectValue
                                       placeholder={runtimeT(
                                          'placeholderLine541'
                                       )}
                                    />
                                 </SelectTrigger>
                                 <SelectContent>
                                    <SelectItem value="__auto__">
                                       {runtimeT('textLine544')}
                                    </SelectItem>
                                    {c.footerGroups.map((group) => (
                                       <SelectItem
                                          key={group.id}
                                          value={group.id}
                                       >
                                          {group.title}
                                       </SelectItem>
                                    ))}
                                 </SelectContent>
                              </Select>
                              {item.group &&
                              !c.footerGroups.some(
                                 (group) =>
                                    group.id === item.group ||
                                    group.title === item.group
                              ) ? (
                                 <span className="text-xs text-muted-foreground">
                                    {runtimeT('textLine563')}
                                    {item.group}
                                 </span>
                              ) : null}
                           </div>
                        ) : null}
                        <div className="flex flex-wrap items-center gap-2">
                           <ContentIcon name={item.icon} />
                           <label className="text-xs">
                              <ControlInput
                                 type="checkbox"
                                 disabled={item.action !== LINK}
                                 checked={item.visible}
                                 onChange={(e) => {
                                    updateItem(region, item.id, {
                                       visible: e.target.checked,
                                    })
                                 }}
                              />{' '}
                              {runtimeT('textLine581')}
                           </label>
                           <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={runtimeT('aria_labelLine588')}
                              onClick={() => {
                                 move(region, index, -1)
                              }}
                           >
                              {runtimeT('textLine456')}
                           </Button>
                           <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={runtimeT('aria_labelLine599')}
                              onClick={() => {
                                 move(region, index, 1)
                              }}
                           >
                              {runtimeT('textLine468')}
                           </Button>
                           <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              disabled={item.action !== LINK}
                              className="text-destructive disabled:opacity-40"
                              aria-label={runtimeT('aria_labelLine612')}
                              onClick={() => {
                                 patchContent({
                                    menus: {
                                       ...c.menus,
                                       [region]: c.menus[region].filter(
                                          (x) => x.id !== item.id
                                       ),
                                    },
                                 })
                              }}
                           >
                              {runtimeT('textLine480')}
                           </Button>
                        </div>
                     </div>
                  ))}
               </section>
            ))}
         {tab === HOME && (
            <HomeSectionsEditor
               sections={c.homepage.sections}
               onChange={(sections) => {
                  patchContent({ homepage: { sections } })
               }}
            />
         )}
         {tab === PAGES && (
            <EditablePagesEditor
               defaults={pageDefaults}
               pages={c.pages}
               onChange={(pages) => {
                  patchContent({ pages })
               }}
            />
         )}
         {tab === CONTACT && (
            <section className="grid gap-3 rounded-xl border bg-card p-5 md:grid-cols-2">
               <h2 className="text-lg font-bold md:col-span-2">
                  {runtimeT('textLine679')}
               </h2>
               {([EMAIL, PHONE, HOURS, ADDRESS] as const).map((key) => (
                  <label key={key} className="block">
                     {
                        {
                           email: runtimeT('emailLine686'),
                           phone: runtimeT('phoneLine687'),
                           hours: runtimeT('hoursLine688'),
                           address: runtimeT('addressLine689'),
                        }[key]
                     }
                     <ControlInput
                        dir={
                           key === EMAIL || key === PHONE
                              ? STRING_DIR_KEY_EMAIL
                              : STRING_DIR_KEY_EMAIL_2
                        }
                        className="mt-1 w-full rounded border bg-background p-2"
                        value={c.contact[key]}
                        onChange={(e) => {
                           patchContent({
                              contact: { ...c.contact, [key]: e.target.value },
                           })
                        }}
                     />
                  </label>
               ))}
            </section>
         )}
         {tab === CONTACT && (
            <RepeatableList
               title={runtimeT('titleLine708')}
               items={c.socials}
               onChange={(socials) => {
                  patchContent({ socials })
               }}
            />
         )}
         {tab === CONTACT && (
            <TrustList
               items={c.trust}
               onChange={(trust) => {
                  patchContent({ trust })
               }}
            />
         )}
         <div className="sticky bottom-3 z-10 flex flex-wrap items-center gap-3 rounded-xl border bg-background/95 p-3 shadow backdrop-blur">
            <Button
               type="button"
               disabled={busy || !dirtyForTab}
               onClick={() => {
                  void save()
               }}
            >
               {busy ? t('saving') : t('saveSection')}
            </Button>
            {dirty && (
               <span className="text-xs text-muted-foreground">
                  {t('unsavedChanges')}
               </span>
            )}
            <span role="status" aria-live="polite">
               {notice}
            </span>
         </div>
      </div>
   )
}
function RepeatableList({
   title,
   items,
   onChange,
}: Readonly<{
   title: string
   items: { id: string; label: string; href: string; icon: ContentIconName }[]
   onChange: (
      v: { id: string; label: string; href: string; icon: ContentIconName }[]
   ) => void
}>) {
   return (
      <section className="space-y-3 rounded-xl border bg-card p-5">
         <h2 className="text-lg font-bold">{title}</h2>
         {items.map((item, i) => (
            <div key={item.id} className="flex flex-wrap gap-2">
               <ControlInput
                  aria-label={runtimeT('aria_labelLine499')}
                  className="rounded border bg-background p-2"
                  value={item.label}
                  onChange={(e) => {
                     onChange(
                        items.map((x, j) =>
                           j === i ? { ...x, label: e.target.value } : x
                        )
                     )
                  }}
               />
               <LinkPicker
                  value={item.href}
                  onChange={(href) => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, href } : x))
                     )
                  }}
               />
               <IconPicker
                  value={item.icon}
                  onChange={(icon) => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, icon } : x))
                     )
                  }}
               />
               <Button
                  variant="outline"
                  onClick={() => {
                     onChange(items.filter((_, j) => j !== i))
                  }}
               >
                  {runtimeT('textLine794')}
               </Button>
            </div>
         ))}
         <Button
            variant="outline"
            onClick={() => {
               const formatSocialLine801 =
                  `social-${crypto.randomUUID().slice(0, ID_CUSTOM_CRYPTO_RANDOM_U_8)}` as const
               onChange([
                  ...items,
                  {
                     id: formatSocialLine801,
                     label: runtimeT('labelLine806'),
                     href: HTTPS,
                     icon: LINK,
                  },
               ])
            }}
         >
            {runtimeT('textLine812')}
         </Button>
      </section>
   )
}
function TrustList({
   items,
   onChange,
}: Readonly<{
   items: StorefrontContent['trust']
   onChange: (v: StorefrontContent['trust']) => void
}>) {
   return (
      <section className="space-y-3 rounded-xl border bg-card p-5">
         <h2 className="text-lg font-bold">{runtimeT('textLine827')}</h2>
         {items.map((item, i) => (
            <div key={item.id} className="space-y-2 rounded-lg border p-3">
               <ControlInput
                  aria-label={runtimeT('aria_labelLine831')}
                  className="rounded border bg-background p-2"
                  value={item.label}
                  onChange={(e) => {
                     onChange(
                        items.map((x, j) =>
                           j === i ? { ...x, label: e.target.value } : x
                        )
                     )
                  }}
               />
               <LinkPicker
                  label={runtimeT('labelLine843')}
                  value={item.href}
                  onChange={(href) => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, href } : x))
                     )
                  }}
               />
               <MediaField
                  value={item.image ? [item.image] : []}
                  onChange={(url) => {
                     onChange(
                        items.map((x, j) =>
                           j === i ? { ...x, image: url } : x
                        )
                     )
                  }}
                  onRemove={() => {
                     onChange(
                        items.map((x, j) => (j === i ? { ...x, image: '' } : x))
                     )
                  }}
               />
               <Button
                  variant="outline"
                  onClick={() => {
                     onChange(items.filter((_, j) => j !== i))
                  }}
               >
                  {runtimeT('textLine871')}
               </Button>
            </div>
         ))}
         <Button
            variant="outline"
            onClick={() => {
               const trustId = `trust-${crypto.randomUUID().slice(0, ID_CUSTOM_CRYPTO_RANDOM_U_8)}`
               onChange([
                  ...items,
                  {
                     id: trustId,
                     label: runtimeT('labelLine883'),
                     href: ROOT_PATH,
                     image: '',
                  },
               ])
            }}
         >
            {runtimeT('textLine889')}
         </Button>
      </section>
   )
}
