import { previewSqlFromSource } from '@/../tests/phase-one-preview-sql.mjs'
import { readFileSync } from 'node:fs'

// eslint-disable-next-line security/detect-non-literal-fs-filename -- fixed repo-relative URL
const source = readFileSync(
   new URL('../../../src/lib/category-preview-products.ts', import.meta.url),
   'utf8'
)

describe('phase-one production SQL acceptance', () => {
   it('extracts the actual Prisma.sql preview and binds the requested ids for pg', () => {
      const sql = previewSqlFromSource(source)
      expect(sql).toContain('unnest($1::text[])')
      expect(sql).toContain('CROSS JOIN LATERAL')
      expect(sql).toContain('LIMIT 4')
   })

   it('fails clearly when the production query has been refactored', () => {
      expect(() => previewSqlFromSource('no query')).toThrow(
         /Cannot find the Prisma.sql category preview/
      )
   })
})
