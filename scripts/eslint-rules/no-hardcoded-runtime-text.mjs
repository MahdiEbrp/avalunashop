// Structural identifiers (imports, object keys, types and JSX mechanics) are
// not display copy. Runtime messages belong in fa.json; other runtime values
// belong in named constants.
const displayAttributes = new Set([
   'alt',
   'title',
   'placeholder',
   'aria-label',
   'aria-description',
   'aria-placeholder',
   'label',
   'description',
   'loadingLabel',
])
const persian = /[\u0600-\u06FF]/u
const displaySetters = new Set([
   'setMessage',
   'setError',
   'setNotice',
   'setStatusMessage',
])

function isDisplayCall(node) {
   const call = node.parent
   if (call?.type !== 'CallExpression' || !call.arguments.includes(node))
      return false
   const callee = call.callee
   return (
      (callee.type === 'Identifier' && displaySetters.has(callee.name)) ||
      (callee.type === 'MemberExpression' &&
         callee.object.type === 'Identifier' &&
         callee.object.name === 'toast')
   )
}

function isNamedConstant(node) {
   for (let current = node; current?.parent; current = current.parent) {
      const parent = current.parent
      if (parent.type === 'VariableDeclarator') {
         return (
            parent.init === current &&
            parent.id.type === 'Identifier' &&
            parent.parent?.kind === 'const'
         )
      }
      if (
         parent.type === 'NewExpression' &&
         parent.callee.type === 'Identifier' &&
         ['Set', 'Map'].includes(parent.callee.name)
      )
         continue
      // Prisma.sql parameterizes interpolations; String.raw preserves the
      // escaped JSON/script characters. Both can be extracted as named data.
      if (
         parent.type === 'TaggedTemplateExpression' &&
         parent.quasi === current &&
         parent.tag.type === 'MemberExpression' &&
         !parent.tag.computed &&
         ((parent.tag.object.name === 'Prisma' &&
            parent.tag.property.name === 'sql') ||
            (parent.tag.object.name === 'String' &&
               parent.tag.property.name === 'raw'))
      )
         continue
      if (
         ![
            'ObjectExpression',
            'ArrayExpression',
            'Property',
            'TSAsExpression',
            'TSSatisfiesExpression',
         ].includes(parent.type)
      )
         return false
   }
   return false
}

// next/font's build-time transform reads the AST, not evaluated constants.
// Its options must remain literal so Turbopack can produce font assets.
function isFontLoaderOption(node, fontLoaders) {
   let current = node
   while (current.parent && current.parent.type !== 'CallExpression')
      current = current.parent
   const call = current.parent
   return (
      call?.callee?.type === 'Identifier' &&
      fontLoaders.has(call.callee.name) &&
      current.type === 'ObjectExpression' &&
      call.arguments.includes(current)
   )
}

function isStyleLiteral(node) {
   for (let current = node.parent; current; current = current.parent) {
      if (current.type === 'JSXAttribute' && current.name.name === 'className')
         return true
      if (
         current.type === 'CallExpression' &&
         current.callee.type === 'Identifier' &&
         ['cn', 'clsx', 'cva', 'twMerge'].includes(current.callee.name)
      )
         return true
      if (
         current.type === 'FunctionExpression' ||
         current.type === 'ArrowFunctionExpression'
      )
         break
   }
   return false
}

function isStructural(node) {
   const parent = node.parent
   if (!parent) return false
   if (
      (parent.type === 'ImportDeclaration' ||
         parent.type === 'ExportNamedDeclaration' ||
         parent.type === 'ExportAllDeclaration' ||
         parent.type === 'ImportExpression' ||
         parent.type === 'TSExternalModuleReference' ||
         parent.type === 'TSImportType') &&
      (parent.source === node ||
         parent.expression === node ||
         parent.argument === node)
   )
      return true
   if (parent.type === 'Property' && parent.key === node && !parent.computed)
      return true
   if (
      parent.type === 'MethodDefinition' &&
      parent.key === node &&
      !parent.computed
   )
      return true
   if (parent.type === 'TSLiteralType') return true
   // `typeof` comparison tokens are JavaScript's type grammar. Replacing
   // them with variables prevents TypeScript from narrowing the checked value.
   if (
      parent.type === 'BinaryExpression' &&
      ['===', '!==', '==', '!='].includes(parent.operator) &&
      ((parent.left === node &&
         parent.right.type === 'UnaryExpression' &&
         parent.right.operator === 'typeof') ||
         (parent.right === node &&
            parent.left.type === 'UnaryExpression' &&
            parent.left.operator === 'typeof'))
   )
      return true
   // Ambient module names are declarations, not values evaluated at runtime.
   if (parent.type === 'TSModuleDeclaration' && parent.id === node) return true
   // React DevTools identity is framework metadata, not display copy or data.
   if (
      parent.type === 'AssignmentExpression' &&
      parent.right === node &&
      parent.left.type === 'MemberExpression' &&
      !parent.left.computed &&
      parent.left.property.name === 'displayName'
   )
      return true
   if (
      parent.type === 'CallExpression' &&
      parent.callee.type === 'Identifier' &&
      ['t', 'runtimeT'].includes(parent.callee.name) &&
      parent.arguments.includes(node)
   )
      return true
   // Raw translation is required when the translated value is literal HTML:
   // ICU treats HTML tags as rich-text placeholders during normal formatting.
   if (
      parent.type === 'CallExpression' &&
      parent.arguments.includes(node) &&
      parent.callee.type === 'MemberExpression' &&
      !parent.callee.computed &&
      parent.callee.object.type === 'Identifier' &&
      ['t', 'runtimeT'].includes(parent.callee.object.name) &&
      parent.callee.property.name === 'raw'
   )
      return true
   if (isStyleLiteral(node)) return true
   if (parent.type === 'ExpressionStatement' && parent.directive) return true
   return false
}

const noHardcodedRuntimeText = {
   meta: {
      type: 'problem',
      docs: {
         description:
            'Translate display copy and name other runtime string values',
      },
      schema: [],
      messages: {
         translate:
            'Move user-visible text to fa.json and render it via the translation API.',
         constant:
            'Extract this runtime string into a meaningfully named constant.',
      },
   },
   create(context) {
      const fontLoaders = new Set(
         context.sourceCode.ast.body
            .filter(
               (statement) =>
                  statement.type === 'ImportDeclaration' &&
                  typeof statement.source.value === 'string' &&
                  statement.source.value.startsWith('next/font/')
            )
            .flatMap((statement) =>
               statement.specifiers.map((specifier) => specifier.local.name)
            )
      )
      return {
         JSXText(node) {
            if (node.value.trim())
               context.report({ node, messageId: 'translate' })
         },
         Literal(node) {
            if (
               typeof node.value !== 'string' ||
               !node.value.trim() ||
               isFontLoaderOption(node, fontLoaders) ||
               isStructural(node)
            )
               return
            const parent = node.parent
            if (parent.type === 'JSXAttribute') {
               const name = parent.name.name
               if (displayAttributes.has(name)) {
                  if (node.value.trim())
                     context.report({ node, messageId: 'translate' })
               }
               // JSX mechanics and Tailwind class strings must remain statically
               // analyzable (shadcn/require-static-classes).
               return
            }
            if (
               parent.type === 'JSXExpressionContainer' &&
               parent.parent.type === 'JSXAttribute' &&
               displayAttributes.has(parent.parent.name.name)
            ) {
               context.report({ node, messageId: 'translate' })
               return
            }
            if (persian.test(node.value) || isDisplayCall(node)) {
               context.report({ node, messageId: 'translate' })
            } else if (!isNamedConstant(node) && node.value) {
               context.report({ node, messageId: 'constant' })
            }
         },
         TemplateLiteral(node) {
            if (
               isDisplayCall(node) ||
               node.quasis.some((part) => persian.test(part.value.cooked ?? ''))
            ) {
               context.report({ node, messageId: 'translate' })
            } else if (
               !isNamedConstant(node) &&
               node.quasis.some((part) => part.value.cooked)
            ) {
               context.report({ node, messageId: 'constant' })
            }
         },
      }
   },
}

export default noHardcodedRuntimeText
