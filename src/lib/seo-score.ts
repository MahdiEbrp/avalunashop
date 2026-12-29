/**
 * Pure SEO scoring for catalogue/content entities.
 *
 * The score answers one question for the operator: «این صفحه چقدر برای
 * موتور جستجو آماده است؟» Every check is deterministic and side-effect free
 * so the same input always yields the same score in the panel, in tests and
 * in any future export. Weights per entity kind sum to 100; a `warn` earns
 * half its weight, a `fail` earns nothing.
 */

export type SeoEntityKind = 'product' | 'category' | 'blog' | 'brand'
export type SeoCheckStatus = 'pass' | 'warn' | 'fail'
export type SeoGrade = 'excellent' | 'good' | 'needs-work' | 'weak'
export type SeoSeverity = 'critical' | 'warning' | 'suggestion'

export interface SeoCheck {
   id: string
   label: string
   status: SeoCheckStatus
   weight: number
   hint: string
   severity: SeoSeverity
}

export interface SeoScore {
   score: number
   grade: SeoGrade
   gradeLabel: string
   checks: SeoCheck[]
}

export interface ProductSeoInput {
   title: string
   seoTitle?: string | null
   seoDescription?: string | null
   slug?: string | null
   description?: string | null
   imageCount: number
   keywordCount: number
   price: number
   stock: number
   categoryCount: number
   hasBrand: boolean
   attributeCount: number
}

export interface CategorySeoInput {
   title: string
   seoTitle?: string | null
   seoDescription?: string | null
   description?: string | null
   hasImage: boolean
   productCount: number
   isActive: boolean
}

export interface BlogSeoInput {
   title: string
   slug: string
   description?: string | null
   hasCover: boolean
   content?: string | null
   keywordCount: number
}

export interface BrandSeoInput {
   title: string
   seoTitle?: string | null
   seoDescription?: string | null
   description?: string | null
   hasLogo: boolean
   productCount: number
}

const GRADE_LABELS: Record<SeoGrade, string> = {
   excellent: 'عالی',
   good: 'خوب',
   'needs-work': 'نیازمند بهبود',
   weak: 'ضعیف',
}

export function seoGrade(score: number): SeoGrade {
   if (score >= 85) return 'excellent'
   if (score >= 70) return 'good'
   if (score >= 50) return 'needs-work'
   return 'weak'
}

function text(value?: string | null): string {
   return value?.trim() ?? ''
}

function lengthStatus(
   value: string,
   idealMin: number,
   idealMax: number
): SeoCheckStatus {
   if (!value) return 'fail'
   return value.length >= idealMin && value.length <= idealMax ? 'pass' : 'warn'
}

/** Latin lowercase words joined by single hyphens — the canonical URL shape. */
export function isCleanSlug(slug: string): boolean {
   if (!slug || slug.length > 80) return false
   return slug.split('-').every((part) => {
      if (!part) return false
      for (let index = 0; index < part.length; index += 1) {
         const code = part.codePointAt(index) ?? 0
         const isLower = code >= 97 && code <= 122
         const isDigit = code >= 48 && code <= 57
         if (!isLower && !isDigit) return false
      }
      return true
   })
}

function slugStatus(slug: string): SeoCheckStatus {
   if (!slug) return 'fail'
   if (!isCleanSlug(slug)) return 'warn'
   return slug.length >= 3 ? 'pass' : 'warn'
}

function tiered(value: number, passAt: number, warnAt: number): SeoCheckStatus {
   if (value >= passAt) return 'pass'
   return value >= warnAt ? 'warn' : 'fail'
}

function finish(checks: SeoCheck[]): SeoScore {
   let earned = 0
   for (const check of checks) {
      if (check.status === 'pass') earned += check.weight
      else if (check.status === 'warn') earned += check.weight / 2
   }
   const score = Math.round(earned)
   const grade = seoGrade(score)
   return { score, grade, gradeLabel: GRADE_LABELS[grade], checks }
}

/** Meta title/description checks, identical for every entity kind. */
function metaChecks(
   seoTitle: string | null | undefined,
   seoDescription: string | null | undefined,
   fallbackTitle: string
): SeoCheck[] {
   return [
      {
         id: 'meta-title',
         label: 'عنوان سئو (متا تایتل)',
         status: seoTitle?.trim()
            ? lengthStatus(text(seoTitle), 20, 60)
            : 'warn',
         weight: 10,
         hint: `عنوان سئوی اختصاصی ۲۰ تا ۶۰ نویسه‌ای نرخ کلیک را بالا می‌برد؛ خالی باشد «${fallbackTitle}» نمایش داده می‌شود.`,
         severity: 'warning',
      },
      {
         id: 'meta-description',
         label: 'توضیحات متا',
         status: lengthStatus(text(seoDescription), 120, 160),
         weight: 20,
         hint: 'توضیحات متای ۱۲۰ تا ۱۶۰ نویسه‌ای بنویسید؛ نبودنش مهم‌ترین هشدار است.',
         severity: 'critical',
      },
   ]
}

export function scoreProductSeo(input: ProductSeoInput): SeoScore {
   const title = text(input.title)
   const description = text(input.description)
   const slug = text(input.slug)
   return finish([
      {
         id: 'title',
         label: 'عنوان محصول',
         status: lengthStatus(title, 10, 70),
         weight: 10,
         hint: 'عنوانی روشن بین ۱۰ تا ۷۰ نویسه بنویسید.',
         severity: 'critical',
      },
      ...metaChecks(input.seoTitle, input.seoDescription, title),
      {
         id: 'slug',
         label: 'نشانی صفحه (اسلاگ)',
         status: slugStatus(slug),
         weight: 10,
         hint: 'اسلاگ لاتین کوتاه با خط تیره، بدون فاصله و نویسه اضافه.',
         severity: 'critical',
      },
      {
         id: 'description',
         label: 'توضیحات محصول',
         status: tiered(description.length, 300, 80),
         weight: 15,
         hint: 'توضیحات دست‌کم ۳۰۰ نویسه‌ای از محتوای کم‌عمق جلوگیری می‌کند.',
         severity: 'critical',
      },
      {
         id: 'images',
         label: 'تصویر محصول',
         status: tiered(input.imageCount, 3, 1),
         weight: 10,
         hint: 'دست‌کم سه تصویر؛ متن جایگزین از عنوان محصول ساخته می‌شود.',
         severity: 'critical',
      },
      {
         id: 'keywords',
         label: 'کلیدواژه‌ها',
         status: tiered(input.keywordCount, 3, 1),
         weight: 5,
         hint: 'سه تا پنج کلیدواژه مرتبط اضافه کنید.',
         severity: 'suggestion',
      },
      {
         id: 'offer',
         label: 'قیمت و موجودی برای نتایج غنی',
         status: input.price > 0 ? tiered(input.stock, 1, 0) : 'fail',
         weight: 5,
         hint: 'قیمت و موجودی معتبر شانس نمایش غنی در گوگل را بالا می‌برد.',
         severity: 'warning',
      },
      {
         id: 'category',
         label: 'دسته‌بندی',
         status: input.categoryCount > 0 ? 'pass' : 'fail',
         weight: 5,
         hint: 'محصول را دست‌کم به یک دسته وصل کنید.',
         severity: 'warning',
      },
      {
         id: 'brand',
         label: 'برند',
         status: input.hasBrand ? 'pass' : 'fail',
         weight: 5,
         hint: 'برند محصول را مشخص کنید.',
         severity: 'warning',
      },
      {
         id: 'attributes',
         label: 'ویژگی‌های محصول',
         status: tiered(input.attributeCount, 3, 1),
         weight: 5,
         hint: 'ویژگی‌های بیشتر، محتوای صفحه را کامل‌تر می‌کند.',
         severity: 'suggestion',
      },
   ])
}

export function scoreCategorySeo(input: CategorySeoInput): SeoScore {
   const description = text(input.description)
   return finish([
      {
         id: 'title',
         label: 'نام دسته',
         status: lengthStatus(text(input.title), 3, 60),
         weight: 15,
         hint: 'نام دسته کوتاه و روشن باشد.',
         severity: 'critical',
      },
      ...metaChecks(input.seoTitle, input.seoDescription, text(input.title)),
      {
         id: 'description',
         label: 'توضیحات دسته',
         status: tiered(description.length, 200, 60),
         weight: 20,
         hint: 'توضیحات دست‌کم ۲۰۰ نویسه‌ای برای صفحه دسته بنویسید.',
         severity: 'critical',
      },
      {
         id: 'image',
         label: 'تصویر دسته',
         status: input.hasImage ? 'pass' : 'fail',
         weight: 15,
         hint: 'برای دسته تصویر بگذارید تا در اشتراک‌گذاری و جستجو دیده شود.',
         severity: 'warning',
      },
      {
         id: 'products',
         label: 'محصول در دسته',
         status: tiered(input.productCount, 4, 1),
         weight: 10,
         hint: 'دسته خالی ارزش سئویی ندارد؛ محصول اضافه کنید یا پنهانش کنید.',
         severity: 'warning',
      },
      {
         id: 'active',
         label: 'فعال بودن دسته',
         status: input.isActive ? 'pass' : 'fail',
         weight: 10,
         hint: 'دسته غیرفعال در فروشگاه دیده نمی‌شود.',
         severity: 'suggestion',
      },
   ])
}

export function scoreBlogSeo(input: BlogSeoInput): SeoScore {
   const content = text(input.content)
   const headings = content
      .split('\n')
      .filter(
         (line) => line.startsWith('## ') || line.startsWith('### ')
      ).length
   return finish([
      {
         id: 'title',
         label: 'عنوان مقاله',
         status: lengthStatus(text(input.title), 15, 70),
         weight: 15,
         hint: 'عنوان ۱۵ تا ۷۰ نویسه‌ای و روشن بنویسید.',
         severity: 'critical',
      },
      {
         id: 'slug',
         label: 'نشانی مقاله (اسلاگ)',
         status: slugStatus(text(input.slug)),
         weight: 15,
         hint: 'اسلاگ لاتین کوتاه با خط تیره.',
         severity: 'critical',
      },
      {
         id: 'meta-description',
         label: 'چکیده / توضیحات متا',
         status: lengthStatus(text(input.description), 120, 160),
         weight: 20,
         hint: 'چکیده ۱۲۰ تا ۱۶۰ نویسه‌ای برای نتایج جستجو بنویسید.',
         severity: 'critical',
      },
      {
         id: 'cover',
         label: 'تصویر شاخص',
         status: input.hasCover ? 'pass' : 'fail',
         weight: 15,
         hint: 'تصویر شاخص برای اشتراک‌گذاری و نتایج غنی لازم است.',
         severity: 'critical',
      },
      {
         id: 'content',
         label: 'عمق محتوا',
         status: tiered(content.length, 1500, 600),
         weight: 20,
         hint: 'مقاله دست‌کم ۱۵۰۰ نویسه محتوای واقعی داشته باشد.',
         severity: 'critical',
      },
      {
         id: 'headings',
         label: 'تیترهای داخلی',
         status: tiered(headings, 2, 1),
         weight: 5,
         hint: 'با تیترهای ## ساختار مقاله را مشخص کنید.',
         severity: 'suggestion',
      },
      {
         id: 'keywords',
         label: 'کلیدواژه‌ها',
         status: tiered(input.keywordCount, 3, 1),
         weight: 10,
         hint: 'سه تا پنج کلیدواژه مرتبط اضافه کنید.',
         severity: 'suggestion',
      },
   ])
}

export function scoreBrandSeo(input: BrandSeoInput): SeoScore {
   const description = text(input.description)
   return finish([
      {
         id: 'title',
         label: 'نام برند',
         status: lengthStatus(text(input.title), 2, 60),
         weight: 15,
         hint: 'نام برند روشن و یکتا باشد.',
         severity: 'critical',
      },
      ...metaChecks(input.seoTitle, input.seoDescription, text(input.title)),
      {
         id: 'description',
         label: 'توضیحات برند',
         status: tiered(description.length, 150, 50),
         weight: 20,
         hint: 'توضیحات دست‌کم ۱۵۰ نویسه‌ای درباره برند بنویسید.',
         severity: 'critical',
      },
      {
         id: 'logo',
         label: 'لوگوی برند',
         status: input.hasLogo ? 'pass' : 'fail',
         weight: 20,
         hint: 'لوگو برای صفحه برند و اشتراک‌گذاری لازم است.',
         severity: 'warning',
      },
      {
         id: 'products',
         label: 'محصول برند',
         status: tiered(input.productCount, 4, 1),
         weight: 15,
         hint: 'برند بدون محصول صفحه‌ای برای ایندکس ندارد.',
         severity: 'warning',
      },
   ])
}
