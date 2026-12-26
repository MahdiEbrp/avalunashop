'use client'

import { JalaliDateRangeField } from '@/components/admin/shared/jalali-date-range-field'
import { MediaField } from '@/components/admin/shared/media-field'
import { Button } from '@/components/admin/ui/button'
import { Checkbox } from '@/components/admin/ui/checkbox'
import {
   FormControl,
   FormDescription,
   FormField,
   FormItem,
   FormLabel,
   FormMessage,
} from '@/components/admin/ui/form'
import { Input } from '@/components/admin/ui/input'
import { formatJalaliDate } from '@/lib/attribute-inputs'
import {
   BANNER_ARTWORK,
   BANNER_PLACEMENTS,
   type BannerPlacement,
   bannerRatioOff,
} from '@/lib/banners'
import { cn } from '@/lib/utils'
import messages from '@/message/fa.json'
import { addDays, format } from 'date-fns'
import { TriangleAlertIcon } from 'lucide-react'
import { createTranslator } from 'next-intl'
import Image from 'next/image'
import { useState } from 'react'
import type { UseFormReturn } from 'react-hook-form'

import type { BannerFormValues } from './banner-form-schema'

const t = createTranslator({
   locale: 'fa',
   messages,
   namespace: 'adminBanners',
})

export interface BannerCategoryOption {
   id: string
   title: string
   parentId: string | null
}

interface StepProps {
   form: UseFormReturn<BannerFormValues>
   categories: BannerCategoryOption[]
   disabled: boolean
}

/* Mahdi's taste, same as the select triggers: no border, no focus ring —
   a distinct token background carries the focused state. */
const inputClass =
   'min-w-0 border-transparent bg-muted shadow-none focus-visible:bg-accent focus-visible:ring-0 focus-visible:ring-offset-0'

function RequiredMark() {
   return (
      <span aria-hidden="true" className="text-destructive">
         {' *'}
      </span>
   )
}

function TextField({
   form,
   name,
   label,
   placeholder,
   description,
   required,
   dir,
   disabled,
}: Readonly<{
   form: UseFormReturn<BannerFormValues>
   name: 'label' | 'subtitle' | 'ctaLabel' | 'altText' | 'linkUrl'
   label: string
   placeholder: string
   description?: string
   required?: boolean
   dir?: 'ltr'
   disabled: boolean
}>) {
   return (
      <FormField
         control={form.control}
         name={name}
         render={({ field }) => (
            <FormItem className="min-w-0">
               <span className="flex items-center">
                  <FormLabel>{label}</FormLabel>
                  {required ? <RequiredMark /> : null}
               </span>
               <FormControl>
                  <Input
                     disabled={disabled}
                     dir={dir}
                     aria-required={required || undefined}
                     placeholder={placeholder}
                     className={inputClass}
                     {...field}
                     value={field.value ?? ''}
                  />
               </FormControl>
               {description ? (
                  <FormDescription>{description}</FormDescription>
               ) : null}
               <FormMessage />
            </FormItem>
         )}
      />
   )
}

export function BannerStepContent({
   form,
   disabled,
}: Readonly<Omit<StepProps, 'categories'>>) {
   return (
      <div className="grid min-w-0 gap-5">
         <TextField
            form={form}
            name="label"
            label={t('labelLabel')}
            placeholder={t('labelPlaceholder')}
            required
            disabled={disabled}
         />
         <TextField
            form={form}
            name="subtitle"
            label={t('subtitleLabel')}
            placeholder={t('subtitlePlaceholder')}
            description={t('subtitleDesc')}
            disabled={disabled}
         />
         <div className="grid min-w-0 gap-5 sm:grid-cols-2">
            <TextField
               form={form}
               name="ctaLabel"
               label={t('ctaLabelLabel')}
               placeholder={t('ctaLabelPlaceholder')}
               description={t('ctaLabelDesc')}
               disabled={disabled}
            />
            <TextField
               form={form}
               name="linkUrl"
               label={t('linkUrlLabel')}
               placeholder={t('linkUrlPlaceholder')}
               description={t('linkUrlDesc')}
               dir="ltr"
               disabled={disabled}
            />
         </div>
         <TextField
            form={form}
            name="altText"
            label={t('altTextLabel')}
            placeholder={t('altTextPlaceholder')}
            description={t('altTextDesc')}
            disabled={disabled}
         />
      </div>
   )
}

function ratioText(width: number, height: number): string {
   const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b))
   const divisor = gcd(width, height)
   return `${width / divisor}:${height / divisor}`
}

function ArtworkField({
   form,
   name,
   label,
   guidance,
   required,
   disabled,
   spec,
}: Readonly<{
   form: UseFormReturn<BannerFormValues>
   name: 'image' | 'mobileImage'
   label: string
   guidance: string
   required?: boolean
   disabled: boolean
   spec: { width: number; height: number; ratio: number }
}>) {
   const [natural, setNatural] = useState<{
      src: string
      width: number
      height: number
   } | null>(null)
   return (
      <FormField
         control={form.control}
         name={name}
         render={({ field }) => {
            const off =
               field.value && natural?.src === field.value
                  ? bannerRatioOff(natural.width, natural.height, spec)
                  : false
            return (
               <FormItem className="flex h-full min-w-0 flex-col">
                  <span className="flex items-center">
                     <FormLabel>{label}</FormLabel>
                     {required ? <RequiredMark /> : null}
                  </span>
                  <FormDescription className="min-h-10">
                     {guidance}
                  </FormDescription>
                  <FormControl>
                     <MediaField
                        layout="stacked"
                        value={field.value ? [field.value] : []}
                        disabled={disabled}
                        onChange={(url) => {
                           field.onChange(url)
                        }}
                        onRemove={() => {
                           field.onChange('')
                        }}
                     />
                  </FormControl>
                  {field.value ? (
                     /* Dimension probe only: the gallery already shows the
                        artwork; this reads its natural size for the ratio
                        warning without a second visible copy. */
                     // eslint-disable-next-line @next/next/no-img-element -- probe, not presentation
                     <img
                        src={field.value}
                        alt=""
                        aria-hidden="true"
                        className="hidden"
                        onLoad={(event) => {
                           setNatural({
                              src: String(field.value),
                              width: event.currentTarget.naturalWidth,
                              height: event.currentTarget.naturalHeight,
                           })
                        }}
                     />
                  ) : null}
                  <div className="min-h-6">
                     {off && natural ? (
                        <p
                           role="alert"
                           className="flex items-start gap-1.5 text-xs leading-6 text-destructive"
                        >
                           <TriangleAlertIcon
                              className="mt-1 h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                           />
                           {t('imageRatioWarning', {
                              actual: ratioText(natural.width, natural.height),
                              ratio: ratioText(spec.width, spec.height),
                           })}
                        </p>
                     ) : null}
                  </div>
                  <FormMessage />
               </FormItem>
            )
         }}
      />
   )
}

export function BannerStepImages({
   form,
   disabled,
}: Readonly<Omit<StepProps, 'categories'>>) {
   const placement = form.watch('placement')
   const artwork = BANNER_ARTWORK[placement]
   const guidance = (
      key: 'desktopImageGuidance' | 'mobileImageGuidance',
      spec: { width: number; height: number }
   ) =>
      t(key, {
         width: spec.width,
         height: spec.height,
         ratio: ratioText(spec.width, spec.height),
      })
   return (
      <div className="grid min-w-0 items-stretch gap-6 md:grid-cols-2">
         <ArtworkField
            form={form}
            name="image"
            label={t('desktopImageLabel')}
            guidance={guidance('desktopImageGuidance', artwork.desktop)}
            required
            disabled={disabled}
            spec={artwork.desktop}
         />
         <ArtworkField
            form={form}
            name="mobileImage"
            label={t('mobileImageLabel')}
            guidance={guidance('mobileImageGuidance', artwork.mobile)}
            disabled={disabled}
            spec={artwork.mobile}
         />
      </div>
   )
}

const PLACEMENT_KEYS: Record<BannerPlacement, { label: string; desc: string }> =
   {
      HERO: { label: 'placementHero', desc: 'placementHeroDesc' },
      PROMO: { label: 'placementPromo', desc: 'placementPromoDesc' },
      CATEGORY: { label: 'placementCategory', desc: 'placementCategoryDesc' },
   }

export function placementLabel(placement: BannerPlacement): string {
   return t(PLACEMENT_KEYS[placement].label as never)
}

function ScheduleRangeField({
   form,
   disabled,
}: Readonly<{
   form: UseFormReturn<BannerFormValues>
   disabled: boolean
}>) {
   const startsAt = form.watch('startsAt')
   const endsAt = form.watch('endsAt')
   const scheduleError = form.formState.errors.endsAt?.message
   const today = format(new Date(), 'yyyy-MM-dd')
   const setRange = (from: string | null, to: string | null) => {
      form.setValue('startsAt', from, {
         shouldDirty: true,
         shouldValidate: true,
      })
      form.setValue('endsAt', to, { shouldDirty: true, shouldValidate: true })
   }
   return (
      <div className="grid min-w-0 gap-1.5">
         <JalaliDateRangeField
            value={{ from: startsAt ?? null, to: endsAt ?? null }}
            onChange={({ from, to }) => {
               setRange(from, to)
            }}
            label={t('scheduleLabel')}
            placeholder={t('schedulePlaceholder')}
            disabled={disabled}
            clearable
            allowPartial
            allowFutureDays
            triggerClassName="min-h-11 w-full"
            presets={[
               {
                  key: 'next7',
                  label: t('scheduleNext7'),
                  onSelect: () => {
                     setRange(
                        today,
                        format(addDays(new Date(), 6), 'yyyy-MM-dd')
                     )
                  },
               },
               {
                  key: 'next30',
                  label: t('scheduleNext30'),
                  onSelect: () => {
                     setRange(
                        today,
                        format(addDays(new Date(), 29), 'yyyy-MM-dd')
                     )
                  },
               },
               {
                  key: 'fromToday',
                  label: t('scheduleFromToday'),
                  onSelect: () => {
                     setRange(today, null)
                  },
               },
            ]}
         />
         {scheduleError ? (
            <p role="alert" className="text-xs text-destructive">
               {scheduleError}
            </p>
         ) : null}
      </div>
   )
}

export function BannerStepDisplay({
   form,
   categories,
   disabled,
}: Readonly<StepProps>) {
   const placement = form.watch('placement')
   return (
      <div className="grid min-w-0 items-start gap-6 md:grid-cols-2">
         <FormField
            control={form.control}
            name="placement"
            render={({ field }) => (
               <FormItem className="min-w-0">
                  <span className="flex items-center">
                     <FormLabel>{t('placementLabel')}</FormLabel>
                     <RequiredMark />
                  </span>
                  <FormDescription>{t('placementDesc')}</FormDescription>
                  <FormControl>
                     <div
                        role="radiogroup"
                        aria-label={t('placementLabel')}
                        className="grid min-w-0 gap-2 sm:grid-cols-3"
                     >
                        {BANNER_PLACEMENTS.map((value) => {
                           const selected = field.value === value
                           return (
                              <Button
                                 key={value}
                                 type="button"
                                 variant="ghost"
                                 role="radio"
                                 aria-checked={selected}
                                 disabled={disabled}
                                 onClick={() => {
                                    field.onChange(value)
                                 }}
                                 className={cn(
                                    'h-auto min-w-0 flex-col items-start gap-1 whitespace-normal rounded-xl px-3 py-3 text-start',
                                    selected
                                       ? 'bg-accent text-accent-foreground'
                                       : 'bg-muted/60'
                                 )}
                              >
                                 <span className="text-sm font-semibold">
                                    {t(PLACEMENT_KEYS[value].label as never)}
                                 </span>
                                 <span className="text-xs leading-6 text-muted-foreground">
                                    {t(PLACEMENT_KEYS[value].desc as never)}
                                 </span>
                              </Button>
                           )
                        })}
                     </div>
                  </FormControl>
                  <FormMessage />
               </FormItem>
            )}
         />

         <FormField
            control={form.control}
            name="categoryIds"
            render={({ field }) => (
               <FormItem className="min-w-0">
                  <FormLabel>{t('categoriesLabel')}</FormLabel>
                  <FormDescription>
                     {placement === 'CATEGORY'
                        ? t('categoriesDescCategory')
                        : t('categoriesDescOther')}
                  </FormDescription>
                  <FormControl>
                     <fieldset
                        disabled={disabled}
                        className="grid max-h-56 min-w-0 grid-cols-1 gap-1.5 overflow-y-auto rounded-xl bg-muted/40 p-3 sm:grid-cols-2"
                     >
                        {categories.map((category) => {
                           const checked = field.value.includes(category.id)
                           return (
                              <label
                                 key={category.id}
                                 className="flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 transition hover:bg-secondary"
                              >
                                 <Checkbox
                                    checked={checked}
                                    onCheckedChange={(next) => {
                                       field.onChange(
                                          next === true
                                             ? [...field.value, category.id]
                                             : field.value.filter(
                                                  (id) => id !== category.id
                                               )
                                       )
                                    }}
                                 />
                                 <span className="min-w-0 truncate text-xs">
                                    {category.parentId ? '· ' : ''}
                                    {category.title}
                                 </span>
                              </label>
                           )
                        })}
                     </fieldset>
                  </FormControl>
                  <FormMessage />
               </FormItem>
            )}
         />

         <fieldset className="grid min-w-0 gap-4">
            <legend className="text-sm font-semibold">
               {t('scheduleLabel')}
            </legend>
            <p className="text-xs text-muted-foreground">{t('scheduleDesc')}</p>
            <ScheduleRangeField form={form} disabled={disabled} />
         </fieldset>

         <div className="grid min-w-0 gap-5 sm:grid-cols-2">
            <FormField
               control={form.control}
               name="sortOrder"
               render={({ field }) => (
                  <FormItem className="min-w-0">
                     <FormLabel>{t('sortOrderLabel')}</FormLabel>
                     <FormControl>
                        <Input
                           type="number"
                           disabled={disabled}
                           className={inputClass}
                           {...field}
                        />
                     </FormControl>
                     <FormDescription>{t('sortOrderDesc')}</FormDescription>
                     <FormMessage />
                  </FormItem>
               )}
            />
            <FormField
               control={form.control}
               name="isActive"
               render={({ field }) => (
                  <FormItem className="flex flex-row items-start gap-3 rounded-xl bg-muted/40 p-4">
                     <FormControl>
                        <Checkbox
                           checked={field.value}
                           onCheckedChange={field.onChange}
                        />
                     </FormControl>
                     <div className="min-w-0 space-y-1 leading-none">
                        <FormLabel>{t('isActiveLabel')}</FormLabel>
                        <FormDescription>{t('isActiveDesc')}</FormDescription>
                     </div>
                  </FormItem>
               )}
            />
         </div>
      </div>
   )
}

type PreviewMode = 'mobile' | 'desktop' | 'wide'

export function BannerPreview({
   form,
}: Readonly<{ form: UseFormReturn<BannerFormValues> }>) {
   const [previewMode, setPreviewMode] = useState<PreviewMode>('desktop')
   const [label, subtitle, ctaLabel, image, mobileImage] = [
      form.watch('label'),
      form.watch('subtitle'),
      form.watch('ctaLabel'),
      form.watch('image'),
      form.watch('mobileImage'),
   ]
   const previewSrc = previewMode === 'mobile' ? mobileImage || image : image
   return (
      <div className="min-w-0 space-y-3">
         <div
            role="tablist"
            aria-label={t('previewLabel')}
            className="flex flex-wrap items-center gap-1 rounded-lg bg-muted/40 p-1"
         >
            {(
               [
                  ['mobile', 'previewMobile'],
                  ['desktop', 'previewDesktop'],
                  ['wide', 'previewWide'],
               ] as const
            ).map(([mode, key]) => (
               <Button
                  key={mode}
                  type="button"
                  size="sm"
                  role="tab"
                  aria-selected={previewMode === mode}
                  variant={previewMode === mode ? 'default' : 'ghost'}
                  className="min-w-0 flex-1"
                  onClick={() => {
                     setPreviewMode(mode)
                  }}
               >
                  {t(key)}
               </Button>
            ))}
         </div>
         <div
            className={cn(
               'mx-auto w-full min-w-0 overflow-hidden rounded-xl bg-secondary',
               previewMode === 'mobile' && 'max-w-80',
               previewMode === 'desktop' && 'max-w-160',
               previewMode === 'wide' && 'max-w-full'
            )}
         >
            <div className="relative aspect-video w-full sm:aspect-ultrawide">
               {previewSrc ? (
                  <Image
                     src={previewSrc}
                     alt=""
                     fill
                     sizes="(max-width: 640px) 320px, 640px"
                     className="object-cover"
                  />
               ) : (
                  <div className="flex h-full items-center justify-center px-4 text-center text-xs text-muted-foreground">
                     {t('previewEmpty')}
                  </div>
               )}
               <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
               />
               <div className="absolute inset-x-4 bottom-3 flex flex-col items-start gap-1.5 text-white drop-shadow">
                  {label ? (
                     <span className="text-sm font-bold md:text-xl">
                        {label}
                     </span>
                  ) : null}
                  {subtitle ? (
                     <span className="text-xs leading-6 text-white/90">
                        {subtitle}
                     </span>
                  ) : null}
                  {ctaLabel ? (
                     <span className="inline-flex min-h-9 items-center rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground">
                        {ctaLabel}
                     </span>
                  ) : null}
               </div>
            </div>
         </div>
         <p className="text-center text-2xs text-muted-foreground">
            {t('previewHint')}
         </p>
      </div>
   )
}

export function BannerStepReview({
   form,
}: Readonly<{ form: UseFormReturn<BannerFormValues> }>) {
   const values = form.watch()
   const schedule =
      !values.startsAt && !values.endsAt
         ? t('reviewAlways')
         : [
              values.startsAt
                 ? t('reviewFrom', { date: formatJalaliDate(values.startsAt) })
                 : null,
              values.endsAt
                 ? t('reviewUntil', { date: formatJalaliDate(values.endsAt) })
                 : null,
           ]
              .filter(Boolean)
              .join(' · ')
   const rows: [string, string][] = [
      [t('labelLabel'), values.label || '—'],
      [t('reviewPlacement'), placementLabel(values.placement)],
      [t('reviewSchedule'), schedule],
      [t('reviewLink'), values.linkUrl?.trim() || t('reviewNoLink')],
      [
         t('reviewStatus'),
         values.isActive ? t('statusActive') : t('statusInactive'),
      ],
   ]
   return (
      <div className="grid min-w-0 items-start gap-6 md:grid-cols-2">
         <BannerPreview form={form} />
         <dl className="grid min-w-0 gap-2 rounded-xl bg-muted/40 p-4">
            {rows.map(([term, value]) => (
               <div
                  key={term}
                  className="flex min-w-0 flex-wrap items-baseline justify-between gap-2"
               >
                  <dt className="text-xs text-muted-foreground">{term}</dt>
                  <dd className="min-w-0 break-words text-sm font-semibold">
                     {value}
                  </dd>
               </div>
            ))}
         </dl>
      </div>
   )
}
