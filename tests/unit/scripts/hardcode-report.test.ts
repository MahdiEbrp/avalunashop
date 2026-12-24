import { renderHardcodeReport } from '../../../scripts/hardcode-report.mjs'

const root = '/project'

it('lists only affected files with per-rule counts and a stable path order', () => {
   const report = renderHardcodeReport(
      [
         { file: '/project/src/z.ts', rule: '@typescript-eslint/no-magic-numbers' },
         { file: '/project/src/a.tsx', rule: 'hardcodes/no-runtime-text' },
         { file: '/project/src/a.tsx', rule: 'hardcodes/no-runtime-text' },
         { file: '/project/src/a.tsx', rule: '@typescript-eslint/no-magic-numbers' },
      ],
      root
   )
   expect(report).toContain('فایل‌های دارای یافته: 2')
   expect(report).toContain('متن runtime: 2 · عدد جادویی: 2')
   expect(report).toContain('| `src/a.tsx` | 2 | 1 |')
   expect(report).toContain('| `src/z.ts` | 0 | 1 |')
   expect(report.indexOf('`src/a.tsx`')).toBeLessThan(
      report.indexOf('`src/z.ts`')
   )
   expect(report).not.toContain('/project/')
})

it('drops resolved files completely when the next audit has no findings', () => {
   const before = renderHardcodeReport(
      [{ file: '/project/src/resolved.ts', rule: 'hardcodes/no-runtime-text' }],
      root
   )
   const after = renderHardcodeReport([], root)
   expect(before).toContain('`src/resolved.ts`')
   expect(after).toContain('فایل‌های دارای یافته: 0')
   expect(after).not.toContain('`src/resolved.ts`')
})
