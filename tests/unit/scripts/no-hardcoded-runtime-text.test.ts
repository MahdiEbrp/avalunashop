import parser from '@typescript-eslint/parser'
import { type Rule, RuleTester } from 'eslint'

import noHardcodedRuntimeText from '../../../scripts/eslint-rules/no-hardcoded-runtime-text.mjs'

const ruleTester = new RuleTester({
   languageOptions: {
      parserOptions: { ecmaVersion: 'latest', ecmaFeatures: { jsx: true } },
   },
})

ruleTester.run(
   'hardcodes/no-runtime-text',
   noHardcodedRuntimeText as Rule.RuleModule,
   {
      valid: [
         {
            code: "declare module 'next-intl' { interface AppConfig {} }",
            languageOptions: { parser },
         },
         { code: "typeof value === 'string'" },
         { code: "typeof value !== 'object'" },
         { code: "'number' === typeof value" },
         { code: "import thing from './thing'" },
         { code: "'use client'; const API_PATH = '/api/items'" },
         { code: "const FILE_TYPES = { jpeg: 'image/jpeg' }" },
         { code: "const CONTROL_TYPES = new Set(['checkbox', 'radio'])" },
         { code: "Input.displayName = 'Input'" },
         { code: 'const heading = t("heading")' },
         { code: 'const QUERY = Prisma.sql`SELECT ${id}`' },
         { code: 'const HTML_ESCAPE = String.raw`\\u003c`' },
         { code: 'const copy = runtimeT("heading")' },
         { code: 'const html = runtimeT.raw("emailHtml")' },
         { code: '<p>{t("heading")}</p>' },
         { code: '<span>{" "}</span>' },
         { code: '<p className="text-sm">{heading}</p>' },
         {
            code: '<p className={cn("text-sm", active && "font-bold")}>{heading}</p>',
         },
         { code: '<input type="text" name="query" />' },
         {
            code: "import { Baloo_Bhaijaan_2 } from 'next/font/google'; Baloo_Bhaijaan_2({ subsets: ['arabic', 'latin'], display: 'swap', variable: '--font-baloo' })",
         },
      ],
      invalid: [
         { code: '<p>Save changes</p>', errors: [{ messageId: 'translate' }] },
         {
            code: '<img alt="Product image" />',
            errors: [{ messageId: 'translate' }],
         },
         {
            code: '<input placeholder="Search" />',
            errors: [{ messageId: 'translate' }],
         },
         { code: '<p>{"ادامه"}</p>', errors: [{ messageId: 'translate' }] },
         {
            code: 'const LABEL = "ارسال"',
            errors: [{ messageId: 'translate' }],
         },
         { code: 'notify("خطا")', errors: [{ messageId: 'translate' }] },
         {
            code: 'toast.error("Try again")',
            errors: [{ messageId: 'translate' }],
         },
         { code: 'setMessage("Saved")', errors: [{ messageId: 'translate' }] },
         {
            code: 'toast.error(`Failed: ${error}`)',
            errors: [{ messageId: 'translate' }],
         },
         {
            code: "import { Baloo_Bhaijaan_2 } from 'next/font/google'; fetch('arabic'); Baloo_Bhaijaan_2({ subsets: ['arabic'] })",
            errors: [{ messageId: 'constant' }],
         },
         { code: 'fetch("/api/items")', errors: [{ messageId: 'constant' }] },
         {
            code: 'fetch(`/api/items/${id}`)',
            errors: [{ messageId: 'constant' }],
         },
         {
            code: 'const message = `خطا: ${error}`',
            errors: [{ messageId: 'translate' }],
         },
      ],
   }
)
