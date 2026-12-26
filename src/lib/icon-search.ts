/**
 * Search helpers for the icon browser: English lucide names plus Persian
 * aliases for the icons a shop operator is most likely to look for, so
 * «سبد» finds `shopping-bag` and «قلب» finds `heart`.
 */

export const ICON_FA_ALIASES: Record<string, string[]> = {
   home: ['خانه'],
   'shopping-bag': ['سبد خرید', 'خرید'],
   'shopping-cart': ['سبد', 'چرخ خرید'],
   heart: ['قلب', 'علاقه‌مندی'],
   star: ['ستاره', 'امتیاز'],
   user: ['کاربر', 'حساب'],
   users: ['کاربران'],
   phone: ['تلفن', 'تماس'],
   mail: ['ایمیل', 'پست'],
   'map-pin': ['موقعیت', 'آدرس', 'مکان'],
   truck: ['ارسال', 'پست', 'حمل'],
   package: ['بسته', 'مرسوله'],
   gift: ['هدیه'],
   tag: ['برچسب', 'تخفیف'],
   percent: ['تخفیف', 'درصد'],
   shield: ['امنیت', 'ضمانت'],
   'shield-check': ['ضمانت', 'اعتماد'],
   'rotate-ccw': ['بازگشت', 'مرجوعی'],
   clock: ['ساعت', 'زمان'],
   calendar: ['تقویم', 'تاریخ'],
   search: ['جستجو'],
   menu: ['منو'],
   x: ['بستن'],
   check: ['تیک', 'تأیید'],
   plus: ['افزودن'],
   minus: ['کم کردن'],
   trash: ['حذف', 'زباله'],
   pencil: ['ویرایش'],
   settings: ['تنظیمات'],
   bell: ['اعلان', 'زنگ'],
   message: ['پیام'],
   'message-circle': ['پیام', 'چت'],
   send: ['ارسال پیام', 'تلگرام'],
   'credit-card': ['پرداخت', 'کارت'],
   wallet: ['کیف پول'],
   banknote: ['پول', 'نقد'],
   shirt: ['پوشاک', 'لباس'],
   watch: ['ساعت مچی'],
   headphones: ['هدفون'],
   smartphone: ['موبایل', 'گوشی'],
   laptop: ['لپ‌تاپ', 'رایانه'],
   camera: ['دوربین', 'عکس'],
   image: ['تصویر', 'عکس'],
   book: ['کتاب', 'مجله'],
   newspaper: ['مجله', 'خبر'],
   sparkles: ['جدید', 'ویژه'],
   zap: ['سریع', 'برق'],
   flame: ['داغ', 'پرفروش'],
   crown: ['ویژه', 'پریمیوم'],
   gem: ['لوکس', 'جواهر'],
   award: ['جایزه', 'کیفیت'],
   thumbs: ['پسند'],
   'thumbs-up': ['پسند', 'لایک'],
   eye: ['مشاهده', 'بازدید'],
   download: ['دانلود'],
   upload: ['آپلود', 'بارگذاری'],
   share: ['اشتراک'],
   link: ['پیوند', 'لینک'],
   info: ['اطلاعات'],
   'circle-help': ['راهنما', 'پرسش'],
   headset: ['پشتیبانی'],
   'badge-check': ['تأییدشده', 'اصل'],
   leaf: ['طبیعی', 'ارگانیک'],
   sun: ['خورشید', 'تابستان'],
   snowflake: ['زمستان', 'برف'],
   baby: ['کودک', 'نوزاد'],
   dog: ['حیوان'],
   cat: ['گربه'],
   car: ['خودرو', 'ماشین'],
   bike: ['دوچرخه'],
   plane: ['سفر', 'پرواز'],
   coffee: ['قهوه'],
   utensils: ['غذا', 'رستوران'],
   dumbbell: ['ورزش', 'باشگاه'],
   scissors: ['قیچی', 'آرایش'],
   palette: ['رنگ', 'هنر'],
   music: ['موسیقی'],
   play: ['پخش', 'ویدیو'],
   video: ['ویدیو'],
   globe: ['جهان', 'وب'],
   lock: ['قفل', 'امن'],
   key: ['کلید'],
   wrench: ['تعمیر', 'ابزار'],
   ruler: ['اندازه', 'سایز'],
   'shopping-basket': ['سبد'],
   store: ['فروشگاه'],
   warehouse: ['انبار'],
   receipt: ['رسید', 'فاکتور'],
   'file-text': ['سند', 'متن'],
}

export function normalizeIconQuery(value: string): string {
   return value
      .toLowerCase()
      .replaceAll('ي', 'ی')
      .replaceAll('ك', 'ک')
      .replaceAll('‌', ' ')
      .replaceAll(/[-_]+/g, ' ')
      .trim()
      .replaceAll(/\s+/g, ' ')
}

/**
 * Ranked search over lucide kebab names. Exact/prefix name matches first,
 * then alias matches, then substring. Empty query returns everything
 * (caller paginates).
 */
export function searchIconNames(
   names: readonly string[],
   query: string
): string[] {
   const normalized = normalizeIconQuery(query)
   if (!normalized) return [...names]
   const terms = normalized.split(' ')
   const scored: { name: string; score: number }[] = []
   for (const name of names) {
      const nameText = normalizeIconQuery(name)
      const aliases = (ICON_FA_ALIASES[name] ?? []).map((alias) => normalizeIconQuery(alias))
      let score = -1
      if (nameText === normalized) score = 100
      else if (nameText.startsWith(normalized)) score = 80
      else if (aliases.includes(normalized)) score = 90
      else if (aliases.some((alias) => alias.startsWith(normalized))) score = 70
      else if (
         terms.every(
            (term) =>
               nameText.includes(term) ||
               aliases.some((alias) => alias.includes(term))
         )
      ) {
         score = 50
      }
      if (score >= 0) scored.push({ name, score })
   }
   return scored
      .toSorted((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      .map((entry) => entry.name)
}
