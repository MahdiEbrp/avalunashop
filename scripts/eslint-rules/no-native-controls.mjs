const controls = new Set(['button', 'input', 'select', 'textarea'])
const messageBoxes = new Set(['alert', 'confirm', 'prompt'])
const globals = new Set(['window', 'globalThis', 'self'])

const noNativeControls = {
   meta: {
      type: 'problem',
      docs: {
         description:
            'Use design-system controls and dialogs instead of raw browser UI',
      },
      schema: [
         {
            type: 'object',
            properties: { allowPrimitiveMarkup: { type: 'boolean' } },
            additionalProperties: false,
         },
      ],
      messages: {
         control:
            'Use a design-system component instead of the native <{{name}}> control.',
         messageBox:
            'Use the app Dialog/Toast instead of the browser {{name}}() message box.',
      },
   },
   create(context) {
      const allowPrimitiveMarkup =
         context.options[0]?.allowPrimitiveMarkup === true
      function checkTag(node) {
         const name = node.name.name
         if (
            typeof name === 'string' &&
            controls.has(name) &&
            !allowPrimitiveMarkup
         ) {
            context.report({
               node: node.name,
               messageId: 'control',
               data: { name },
            })
         }
      }
      return {
         JSXOpeningElement: checkTag,
         JSXSelfClosingElement: checkTag,
         CallExpression(node) {
            const callee = node.callee
            let name
            if (callee.type === 'Identifier') {
               name = callee.name
            } else if (
               callee.type === 'MemberExpression' &&
               callee.object.type === 'Identifier' &&
               globals.has(callee.object.name)
            ) {
               name = callee.computed
                  ? callee.property.type === 'Literal'
                     ? callee.property.value
                     : undefined
                  : callee.property.type === 'Identifier'
                    ? callee.property.name
                    : undefined
            }
            if (typeof name === 'string' && messageBoxes.has(name)) {
               context.report({
                  node: callee,
                  messageId: 'messageBox',
                  data: { name },
               })
            }
         },
      }
   },
}

export default noNativeControls
