# افزودن خروجی به فهرست ادمین

1. در `src/app/api/admin/<section>/export/route.ts`، `createExportRoute` را از `@/lib/admin/export` وارد کنید و `runtime = 'nodejs'` بگذارید.
2. مجوز `section`، `rateKey` یکتا، `filenameBase` و `sheetName` را تعیین کنید؛ محافظت مجوز را دور نزنید.
3. از همان parser و فیلتر (`where`) فهرست برای `parse`، `count` و `fetch(query, take)` استفاده کنید.
4. در `fetch` فقط ستون‌های مجاز را `select` کنید؛ کلید، توکن، credential و دادهٔ حساس را صادر نکنید.
5. `columns` را به‌صورت فهرست مجاز با `header`، `value` و در صورت نیاز `kind: 'text' | 'number' | 'date'` بنویسید.
6. برای خروجی حساس، `sensitive: true` بگذارید تا قبل از پاسخ رویداد audit ثبت شود.
7. سقف خروجی در helper حداکثر ۵۰۰۰ ردیف است؛ `X-Export-Truncated` را در UI رعایت کنید.
8. در صفحه، `ExportMenu` را با `endpoint`، `filename`، `params`، `count` و `formats={['xlsx', 'csv-semicolon', 'csv']}` رندر کنید.
9. CSV با BOM و خنثی‌سازی فرمول از `src/lib/csv.ts` ساخته می‌شود؛ `csvCell` را کپی نکنید و `sep=;` اضافه نکنید. XLSX تک‌برگی با `src/lib/xlsx.ts` و JSZip ساخته می‌شود؛ مقدارهای متنی `inlineStr` هستند (فرمول اجرا نمی‌شود)، هدر ثابت و نما راست‌به‌چپ است. ساخت ZIP/XML را در routeها کپی نکنید.
10.   تست فیلترها، مجوز، سه فرمت و عدم نشت دادهٔ حساس را اضافه کنید؛ نمونه: `tests/unit/lib/admin-export.test.ts` و `tests/unit/lib/xlsx.test.ts`.
