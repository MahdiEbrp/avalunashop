import type { AttributeTypeName } from '@/lib/attributes'

/**
 * Structured spec presets for the sock catalogue.
 *
 * These are *definitions* for the existing attribute system, not a parallel
 * spec store: `prisma/sql/2026-12-26-sock-spec-presets.sql` seeds them as
 * global `AttributeDefinition` rows (with options and groups), and the
 * product form's specs step can one-tap-create any that are missing through
 * the same admin API a hand-made attribute uses. Values therefore live in
 * `ProductAttributeValue` like every other spec — filterable, groupable,
 * publish-gate aware — and existing products simply have no rows yet.
 *
 * The SQL file and this catalog must agree; `tests/unit/lib/spec-presets`
 * and the PGlite seed test pin the keys/names/options together so the two
 * cannot drift silently.
 *
 * `key` is the stable machine name: PDP icons, spec ordering and the admin
 * preset chips all key on it, so never rename one after it ships.
 */

export interface SpecPreset {
   key: string
   /** Operator/buyer-facing Persian name — the definition's `name`. */
   name: string
   type: AttributeTypeName
   /** «مشخصات فنی» section (`AttributeGroup.name`). */
   group: string
   groupSortOrder: number
   /** Permitted values for select types, in display order. */
   options?: readonly string[]
   /** NUMBER display unit. */
   unit?: string
   /** Offered as a listing facet once products carry values. */
   isFilterable: boolean
}

export const SPEC_PRESET_GROUPS = {
   general: { name: 'مشخصات کلی', sortOrder: 0 },
   care: { name: 'نگهداری و شستشو', sortOrder: 10 },
   authenticity: { name: 'اصالت و گارانتی', sortOrder: 20 },
} as const

export const SPEC_PRESETS: readonly SpecPreset[] = [
   {
      key: 'material',
      name: 'جنس',
      type: 'MULTI_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: [
         'پنبه',
         'پلی‌استر',
         'نایلون',
         'پشم',
         'بامبو',
         'اسپندکس (الاستین)',
         'ویسکوز',
         'اکریلیک',
         'میکروفایبر',
         'ترکیبی',
      ],
      isFilterable: true,
   },
   {
      key: 'leg_type',
      name: 'نوع ساق',
      type: 'SINGLE_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: [
         'کالج (بدون ساق)',
         'مچی',
         'ساق کوتاه',
         'نیم‌ساق',
         'ساق بلند',
         'بالای زانو',
      ],
      isFilterable: true,
   },
   {
      key: 'thickness',
      name: 'ضخامت',
      type: 'SINGLE_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: ['نازک', 'متوسط', 'ضخیم', 'حوله‌ای (خیلی ضخیم)'],
      isFilterable: true,
   },
   {
      key: 'season',
      name: 'مناسب فصل',
      type: 'MULTI_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: ['بهار', 'تابستان', 'پاییز', 'زمستان', 'چهارفصل'],
      isFilterable: true,
   },
   {
      key: 'foot_size',
      name: 'سایز پا',
      type: 'SINGLE_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: ['۳۵ تا ۳۸', '۳۸ تا ۴۱', '۴۱ تا ۴۴', '۴۴ تا ۴۷', 'فری‌سایز'],
      isFilterable: false,
   },
   {
      key: 'audience',
      name: 'مناسب برای',
      type: 'SINGLE_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: ['زنانه', 'مردانه', 'یونیسکس', 'بچگانه'],
      isFilterable: true,
   },
   {
      key: 'usage',
      name: 'کاربرد',
      type: 'MULTI_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: ['روزمره', 'ورزشی', 'رسمی', 'مجلسی', 'طبی (فشاری)', 'کوهنوردی'],
      isFilterable: false,
   },
   {
      key: 'pattern',
      name: 'طرح',
      type: 'SINGLE_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: ['ساده', 'راه‌راه', 'خال‌خال', 'چهارخانه', 'طرح‌دار', 'لوگودار'],
      isFilterable: false,
   },
   {
      key: 'features',
      name: 'ویژگی‌ها',
      type: 'MULTI_SELECT',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      options: [
         'پاشنه تقویت‌شده',
         'پنجه بدون درز',
         'کش ضدلغزش',
         'تنفس‌پذیر',
         'ضدبو',
         'ضدتعریق',
         'کفی حوله‌ای',
         'حمایت قوس پا',
      ],
      isFilterable: false,
   },
   {
      key: 'pack_count',
      name: 'تعداد در بسته',
      type: 'NUMBER',
      group: SPEC_PRESET_GROUPS.general.name,
      groupSortOrder: SPEC_PRESET_GROUPS.general.sortOrder,
      unit: 'جفت',
      isFilterable: false,
   },
   {
      key: 'washing',
      name: 'روش شستشو',
      type: 'MULTI_SELECT',
      group: SPEC_PRESET_GROUPS.care.name,
      groupSortOrder: SPEC_PRESET_GROUPS.care.sortOrder,
      options: [
         'شستشو با ماشین لباسشویی',
         'شستشو با دست',
         'آب سرد',
         'آب ولرم',
         'بدون سفیدکننده',
         'خشک‌کردن در سایه',
         'پشت‌ورو شسته شود',
      ],
      isFilterable: false,
   },
   {
      key: 'origin_country',
      name: 'کشور مبدأ',
      type: 'SINGLE_SELECT',
      group: SPEC_PRESET_GROUPS.authenticity.name,
      groupSortOrder: SPEC_PRESET_GROUPS.authenticity.sortOrder,
      options: [
         'ایران',
         'ترکیه',
         'چین',
         'ویتنام',
         'پاکستان',
         'هند',
         'کره جنوبی',
         'سایر',
      ],
      isFilterable: false,
   },
   {
      key: 'authenticity',
      name: 'اصالت و گارانتی',
      type: 'SINGLE_SELECT',
      group: SPEC_PRESET_GROUPS.authenticity.name,
      groupSortOrder: SPEC_PRESET_GROUPS.authenticity.sortOrder,
      options: ['اصل با گارانتی اصالت و سلامت فیزیکی کالا', 'اصل بدون گارانتی'],
      isFilterable: false,
   },
]

/** Preset keys in display order — PDP/admin ordering for known specs. */
export const SPEC_PRESET_ORDER: readonly string[] = SPEC_PRESETS.map(
   (preset) => preset.key
)

const PRESET_BY_KEY = new Map(
   SPEC_PRESETS.map((preset) => [preset.key, preset])
)
const PRESET_BY_NAME = new Map(
   SPEC_PRESETS.map((preset) => [preset.name, preset])
)

export function specPresetByKey(
   key: string | null | undefined
): SpecPreset | undefined {
   return key ? PRESET_BY_KEY.get(key) : undefined
}

/**
 * The preset a definition corresponds to, by stable key or — for a
 * definition the operator created by hand before the seed — by exact name.
 * Name matching is what stops the specs step offering a second «جنس».
 */
export function specPresetForDefinition(definition: {
   key?: string | null
   name: string
}): SpecPreset | undefined {
   return specPresetByKey(definition.key) ?? PRESET_BY_NAME.get(definition.name)
}

/** Sort rank for a spec key; unknown specs keep their relative order after. */
export function specPresetRank(key: string | null | undefined): number {
   const index = key ? SPEC_PRESET_ORDER.indexOf(key) : -1
   return index === -1 ? SPEC_PRESET_ORDER.length : index
}

/** Presets not yet present among `definitions` (by key or name). */
export function missingSpecPresets(
   definitions: readonly { key?: string | null; name: string }[]
): SpecPreset[] {
   const present = new Set(
      definitions
         .map((definition) => specPresetForDefinition(definition)?.key)
         .filter((key): key is string => key !== undefined)
   )
   return SPEC_PRESETS.filter((preset) => !present.has(preset.key))
}

/**
 * The `POST /api/admin/attributes` body that creates one preset.
 *
 * Global, never required, shown on the PDP: a preset must not block
 * publishing an existing product that predates it, and must appear in every
 * category's specs step without per-category linking. `groupId` is resolved
 * by the caller (the group may need creating first).
 */
export function specPresetCreateBody(
   preset: SpecPreset,
   groupId: string | null
) {
   return {
      name: preset.name,
      key: preset.key,
      type: preset.type,
      ...(preset.unit ? { unit: preset.unit } : {}),
      ...(preset.options && preset.options.length > 0
         ? {
              options: preset.options.map((label) => ({
                 label,
                 value: label,
              })),
           }
         : {}),
      isFilterable: preset.isFilterable,
      isRequired: false,
      showOnProductPage: true,
      isGlobal: true,
      groupId,
      categoryIds: [] as string[],
   }
}
