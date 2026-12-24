import { ESLint } from 'eslint'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { magicNumbersPolicy } from './eslint-rules/magic-numbers-policy.mjs'
import { renderHardcodeReport } from './hardcode-report.mjs'

const reportRequested = process.argv.slice(2).includes('--report')
if (process.argv.slice(2).some((argument) => argument !== '--report')) {
   throw new Error('Usage: node scripts/audit-hardcodes.mjs [--report]')
}

// Full-source audit. This intentionally returns a non-zero exit status until
// every legacy file has been migrated; it does not suppress existing findings.
const eslint = new ESLint({
   overrideConfig: {
      rules: {
         'hardcodes/no-runtime-text': 'error',
         '@typescript-eslint/no-magic-numbers': ['error', magicNumbersPolicy],
      },
   },
})

const results = await eslint.lintFiles('src/**/*.{ts,tsx}')
const findings = results.flatMap((result) =>
   result.messages
      .filter((message) =>
         [
            'hardcodes/no-runtime-text',
            '@typescript-eslint/no-magic-numbers',
         ].includes(message.ruleId)
      )
      .map((message) => ({
         file: result.filePath,
         line: message.line,
         rule: message.ruleId,
      }))
)
const byRule = Object.groupBy(findings, (finding) => finding.rule)
console.log(
   `Hardcoded runtime text: ${byRule['hardcodes/no-runtime-text']?.length ?? 0}`
)
console.log(
   `Magic numbers: ${byRule['@typescript-eslint/no-magic-numbers']?.length ?? 0}`
)
console.log(
   `Affected source files: ${new Set(findings.map((finding) => finding.file)).size}`
)
const byFile = Object.entries(Object.groupBy(findings, (finding) => finding.file))
   .map(([file, items]) => ({ file, count: items.length }))
   .sort((left, right) => right.count - left.count)
console.log('Largest remaining modules:')
for (const { file, count } of byFile.slice(0, 10)) {
   console.log(`  ${file}: ${count}`)
}
for (const finding of findings.slice(0, 25)) {
   console.log(`${finding.file}:${finding.line} ${finding.rule}`)
}
if (findings.length > 25)
   console.log(`… and ${findings.length - 25} more findings`)
if (reportRequested) {
   const root = fileURLToPath(new URL('../', import.meta.url))
   const destination = new URL('../docs/hardcode-remaining.md', import.meta.url)
   writeFileSync(destination, renderHardcodeReport(findings, root))
   console.log('Updated docs/hardcode-remaining.md')
} else if (findings.length) {
   process.exitCode = 1
}
