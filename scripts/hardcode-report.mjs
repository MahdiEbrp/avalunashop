import path from 'node:path'

const TEXT_RULE = 'hardcodes/no-runtime-text'
const NUMBER_RULE = '@typescript-eslint/no-magic-numbers'

/** Render the *current* audit, not a baseline or a manually maintained checklist. */
export function renderHardcodeReport(findings, root = process.cwd()) {
   const files = new Map()
   for (const { file, rule } of findings) {
      const relativePath = path.relative(root, file).split(path.sep).join('/')
      const counts = files.get(relativePath) ?? { text: 0, numbers: 0 }
      if (rule === TEXT_RULE) counts.text += 1
      if (rule === NUMBER_RULE) counts.numbers += 1
      files.set(relativePath, counts)
   }

   const entries = [...files].sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0
   )
   let textCount = 0
   let numberCount = 0
   for (const [, count] of entries) {
      textCount += count.text
      numberCount += count.numbers
   }

   return [
      '# فایل‌های باقی‌مانده با hardcode',
      '',
      'این فهرست خروجی ممیزی سراسری است، نه baseline یا استثنای lint. پس از هر فاز `npm run lint:hardcodes:report` را اجرا کنید و فایل تولیدشده را همراه تغییرات ثبت کنید. فایل‌های بدون یافته به‌صورت خودکار از جدول حذف می‌شوند؛ فایل‌هایی که فقط بخشی از مواردشان اصلاح شده همچنان می‌مانند.',
      '',
      `**فایل‌های دارای یافته: ${entries.length}** · متن runtime: ${textCount} · عدد جادویی: ${numberCount}`,
      '',
      '| فایل | متن runtime | عدد جادویی |',
      '| --- | ---: | ---: |',
      ...entries.map(
         ([file, count]) => `| \`${file}\` | ${count.text} | ${count.numbers} |`
      ),
      '',
   ].join('\n')
}
