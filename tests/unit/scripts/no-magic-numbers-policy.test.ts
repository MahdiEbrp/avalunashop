import eslintPlugin from '@typescript-eslint/eslint-plugin'
import parser from '@typescript-eslint/parser'
import { RuleTester, type Rule } from 'eslint'

import { magicNumbersPolicy } from '../../../scripts/eslint-rules/magic-numbers-policy.mjs'

const ruleTester = new RuleTester({
   languageOptions: { parser, parserOptions: { ecmaVersion: 'latest' } },
})

ruleTester.run(
   'no-magic-numbers policy',
   eslintPlugin.rules['no-magic-numbers'] as unknown as Rule.RuleModule,
   {
      valid: [
         {
            code: 'const MIN = 2; const MAX = 99',
            options: [magicNumbersPolicy],
         },
         { code: 'const data = [0, 1, -1]', options: [magicNumbersPolicy] },
         { code: 'type Direction = 1 | 2', options: [magicNumbersPolicy] },
         { code: 'enum Status { Active = 2 }', options: [magicNumbersPolicy] },
      ],
      invalid: [
         {
            code: 'function size(quantity: number) { return quantity * 12 }',
            options: [magicNumbersPolicy],
            errors: [{ messageId: 'noMagic' }],
         },
         {
            code: 'const size = quantity * 99',
            options: [magicNumbersPolicy],
            errors: [{ messageId: 'noMagic' }],
         },
      ],
   }
)
