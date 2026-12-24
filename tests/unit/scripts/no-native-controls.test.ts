import { RuleTester, type Rule } from 'eslint'

import noNativeControls from '../../../scripts/eslint-rules/no-native-controls.mjs'

const ruleTester = new RuleTester({
   languageOptions: {
      parserOptions: { ecmaVersion: 'latest', ecmaFeatures: { jsx: true } },
   },
})

ruleTester.run('design-system/no-native-controls', noNativeControls as Rule.RuleModule, {
   valid: [
      { code: '<Button type="button">Save</Button>' },
      { code: '<dialog />' },
      { code: '<SelectField><option value="a">A</option></SelectField>' },
      {
         code: '<input type="text" />',
         options: [{ allowPrimitiveMarkup: true }],
      },
      { code: 'const confirmer = () => true; confirmer()' },
      { code: 'const text = "<button>"; /* window.confirm() */' },
   ],
   invalid: [
      ...['input', 'button', 'select', 'textarea'].map((name) => ({
         code: `<${name} />`,
         errors: [{ messageId: 'control' }],
      })),
      {
         code: 'globalThis.confirm("x")',
         options: [{ allowPrimitiveMarkup: true }],
         errors: [{ messageId: 'messageBox' }],
      },
      ...['alert', 'confirm', 'prompt'].flatMap((name) => [
         { code: `${name}('x')`, errors: [{ messageId: 'messageBox' }] },
         {
            code: `globalThis.${name}('x')`,
            errors: [{ messageId: 'messageBox' }],
         },
         {
            code: `window['${name}']('x')`,
            errors: [{ messageId: 'messageBox' }],
         },
      ]),
   ],
})
