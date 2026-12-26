/**
 * Server-side sanitizer for operator-uploaded SVG icons.
 *
 * Strategy: parse the document with a small strict XML parser and REBUILD
 * the output from an allowlist of elements/attributes. Anything not on the
 * list — script, foreignObject, event handlers, external references,
 * styles, animation, links — never reaches the output, so there is no
 * regex-stripping step for an attacker to slip past. DOCTYPE/ENTITY and
 * CDATA are rejected outright (entity-expansion and parser-differential
 * attacks), as are documents over the size/element caps.
 *
 * The rebuilt SVG is additionally served with a sandbox CSP and rendered
 * through `<img>`, so even a sanitizer miss cannot execute in page context.
 */

export const MAX_SVG_BYTES = 64 * 1024
const MAX_ELEMENTS = 512
const MAX_DEPTH = 32

export class SvgSanitizeError extends Error {
   constructor(public code: string) {
      super(code)
      this.name = 'SvgSanitizeError'
   }
}

const ALLOWED_ELEMENTS = new Set([
   'svg',
   'g',
   'defs',
   'path',
   'circle',
   'ellipse',
   'rect',
   'line',
   'polyline',
   'polygon',
   'linearGradient',
   'radialGradient',
   'stop',
   'clipPath',
   'mask',
   'title',
   'desc',
])

const GLOBAL_ATTRS = new Set([
   'id',
   'fill',
   'fill-opacity',
   'fill-rule',
   'stroke',
   'stroke-width',
   'stroke-linecap',
   'stroke-linejoin',
   'stroke-miterlimit',
   'stroke-dasharray',
   'stroke-dashoffset',
   'stroke-opacity',
   'opacity',
   'transform',
   'clip-path',
   'clip-rule',
   'mask',
   'color',
   'visibility',
   'display',
])

const ELEMENT_ATTRS: Record<string, Set<string>> = {
   svg: new Set(['viewBox', 'width', 'height', 'preserveAspectRatio', 'role']),
   path: new Set(['d']),
   circle: new Set(['cx', 'cy', 'r']),
   ellipse: new Set(['cx', 'cy', 'rx', 'ry']),
   rect: new Set(['x', 'y', 'width', 'height', 'rx', 'ry']),
   line: new Set(['x1', 'y1', 'x2', 'y2']),
   polyline: new Set(['points']),
   polygon: new Set(['points']),
   linearGradient: new Set([
      'x1',
      'y1',
      'x2',
      'y2',
      'gradientUnits',
      'gradientTransform',
      'spreadMethod',
   ]),
   radialGradient: new Set([
      'cx',
      'cy',
      'r',
      'fx',
      'fy',
      'fr',
      'gradientUnits',
      'gradientTransform',
      'spreadMethod',
   ]),
   stop: new Set(['offset', 'stop-color', 'stop-opacity']),
   clipPath: new Set(['clipPathUnits']),
   mask: new Set([
      'x',
      'y',
      'width',
      'height',
      'maskUnits',
      'maskContentUnits',
   ]),
}

/* Attribute values may reference only same-document fragments, e.g.
   fill="url(#grad)". Any scheme, host or path is rejected. */
const INTERNAL_URL_PATTERN = /^url\(\s*#[A-Za-z][\w:.-]*\s*\)$/
const SAFE_VALUE_PATTERN = /^[^\u0000-\u001F<>"'`\\]*$/

interface SvgNode {
   tag: string
   attrs: [string, string][]
   children: (SvgNode | string)[]
}

function decodeEntities(raw: string): string {
   return raw.replaceAll(
      /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
      (match, body: string) => {
         switch (body) {
            case 'amp': {
               return '&'
            }
            case 'lt': {
               return '<'
            }
            case 'gt': {
               return '>'
            }
            case 'quot': {
               return '"'
            }
            case 'apos': {
               return "'"
            }
            default: {
               const code = body.startsWith('#x')
                  ? Number.parseInt(body.slice(2), 16)
                  : Number.parseInt(body.slice(1), 10)
               if (!Number.isFinite(code) || code <= 0 || code > 0x10_FF_FF) {
                  throw new SvgSanitizeError('INVALID_ENTITY')
               }
               return String.fromCodePoint(code)
            }
         }
      }
   )
}

function assertNoRawEntities(raw: string) {
   /* A `&` that is not one of the five predefined or a numeric reference
      means an undefined entity — reject rather than guess. Checked on the
      raw text, before decoding turns `&amp;` into a literal `&`. */
   const withoutValid = raw.replaceAll(
      /&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g,
      ''
   )
   if (withoutValid.includes('&')) {
      throw new SvgSanitizeError('INVALID_ENTITY')
   }
}

class Parser {
   private pos = 0
   private elements = 0

   constructor(private input: string) {}

   parseDocument(): SvgNode {
      this.skipMisc()
      const root = this.parseElement(0)
      this.skipMisc()
      if (this.pos !== this.input.length) {
         throw new SvgSanitizeError('TRAILING_CONTENT')
      }
      if (root.tag !== 'svg') throw new SvgSanitizeError('ROOT_NOT_SVG')
      return root
   }

   private skipMisc() {
      for (;;) {
         this.skipWhitespace()
         if (this.input.startsWith('<!--', this.pos)) {
            const end = this.input.indexOf('-->', this.pos + 4)
            if (end === -1) throw new SvgSanitizeError('UNCLOSED_COMMENT')
            this.pos = end + 3
         } else if (this.input.startsWith('<?', this.pos)) {
            const end = this.input.indexOf('?>', this.pos + 2)
            if (end === -1) throw new SvgSanitizeError('UNCLOSED_PI')
            this.pos = end + 2
         } else if (/^<!doctype/i.test(this.input.slice(this.pos))) {
            throw new SvgSanitizeError('DOCTYPE_FORBIDDEN')
         } else {
            return
         }
      }
   }

   private skipWhitespace() {
      while (this.pos < this.input.length && /\s/.test(this.input[this.pos])) {
         this.pos++
      }
   }

   private parseElement(depth: number): SvgNode {
      if (depth > MAX_DEPTH) throw new SvgSanitizeError('TOO_DEEP')
      if (++this.elements > MAX_ELEMENTS) {
         throw new SvgSanitizeError('TOO_MANY_ELEMENTS')
      }
      if (this.input[this.pos] !== '<') {
         throw new SvgSanitizeError('EXPECTED_ELEMENT')
      }
      if (this.input.startsWith('<![CDATA[', this.pos)) {
         throw new SvgSanitizeError('CDATA_FORBIDDEN')
      }
      if (this.input.startsWith('</', this.pos)) {
         throw new SvgSanitizeError('UNEXPECTED_CLOSE')
      }
      this.pos++
      const tag = this.parseName()
      const { attrs, selfClosing } = this.parseAttrs()
      if (selfClosing) return { tag, attrs, children: [] }
      const children = this.parseChildren(tag, depth)
      return { tag, attrs, children }
   }

   private parseAttrs(): { attrs: [string, string][]; selfClosing: boolean } {
      const attrs: [string, string][] = []
      for (;;) {
         this.skipWhitespace()
         if (this.input.startsWith('/>', this.pos)) {
            this.pos += 2
            return { attrs, selfClosing: true }
         }
         if (this.input[this.pos] === '>') {
            this.pos++
            return { attrs, selfClosing: false }
         }
         const name = this.parseName()
         this.skipWhitespace()
         if (this.input[this.pos] !== '=') {
            throw new SvgSanitizeError('EXPECTED_ATTR_VALUE')
         }
         this.pos++
         this.skipWhitespace()
         const quote = this.input[this.pos]
         if (quote !== '"' && quote !== "'") {
            throw new SvgSanitizeError('EXPECTED_ATTR_QUOTE')
         }
         const valueEnd = this.input.indexOf(quote, this.pos + 1)
         if (valueEnd === -1) throw new SvgSanitizeError('UNCLOSED_ATTR')
         const rawValue = this.input.slice(this.pos + 1, valueEnd)
         if (rawValue.includes('<')) {
            throw new SvgSanitizeError('INVALID_ATTR_VALUE')
         }
         assertNoRawEntities(rawValue)
         const value = decodeEntities(rawValue)
         attrs.push([name, value])
         this.pos = valueEnd + 1
      }
   }

   private parseChildren(tag: string, depth: number): (SvgNode | string)[] {
      const children: (SvgNode | string)[] = []
      for (;;) {
         if (this.pos >= this.input.length) {
            throw new SvgSanitizeError('UNCLOSED_ELEMENT')
         }
         if (this.input.startsWith('</', this.pos)) {
            this.parseCloseTag(tag)
            return children
         }
         if (this.skipCommentOrPi()) continue
         if (this.input[this.pos] === '<') {
            children.push(this.parseElement(depth + 1))
            continue
         }
         const text = this.parseText()
         if (text) children.push(text)
      }
   }

   private parseCloseTag(tag: string) {
      this.pos += 2
      const closeTag = this.parseName()
      this.skipWhitespace()
      if (this.input[this.pos] !== '>') {
         throw new SvgSanitizeError('INVALID_CLOSE')
      }
      this.pos++
      if (closeTag !== tag) {
         throw new SvgSanitizeError('MISMATCHED_CLOSE')
      }
   }

   private skipCommentOrPi(): boolean {
      const pairs: [string, string, string][] = [
         ['<!--', '-->', 'UNCLOSED_COMMENT'],
         ['<?', '?>', 'UNCLOSED_PI'],
      ]
      for (const [open, close, code] of pairs) {
         if (!this.input.startsWith(open, this.pos)) continue
         const end = this.input.indexOf(close, this.pos + open.length)
         if (end === -1) throw new SvgSanitizeError(code)
         this.pos = end + close.length
         return true
      }
      return false
   }

   private parseText(): string | null {
      const textEnd = this.input.indexOf('<', this.pos)
      const rawText = this.input.slice(
         this.pos,
         textEnd === -1 ? this.input.length : textEnd
      )
      assertNoRawEntities(rawText)
      const text = decodeEntities(rawText)
      this.pos = textEnd === -1 ? this.input.length : textEnd
      return text.trim() ? text : null
   }

   private parseName(): string {
      const match = /^[A-Za-z_][\w:.-]*/.exec(this.input.slice(this.pos))
      if (!match) throw new SvgSanitizeError('INVALID_NAME')
      this.pos += match[0].length
      return match[0]
   }
}

function escapeAttr(value: string): string {
   return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
}

function escapeText(value: string): string {
   return value
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
}

function sanitizeAttrs(node: SvgNode): [string, string][] {
   const allowed = ELEMENT_ATTRS[node.tag]
   const seen = new Set<string>()
   const result: [string, string][] = []
   for (const [rawName, value] of node.attrs) {
      /* Namespaced attrs (xlink:href, xmlns:*) and event handlers are
         never allowed; xmlns is re-added by the serializer. */
      if (rawName.includes(':')) continue
      const name = rawName
      if (seen.has(name)) continue
      if (!GLOBAL_ATTRS.has(name) && !allowed?.has(name)) continue
      if (!SAFE_VALUE_PATTERN.test(value)) continue
      if (/url\s*\(/i.test(value) && !INTERNAL_URL_PATTERN.test(value.trim())) {
         continue
      }
      if (/javascript:|data:|expression\s*\(/i.test(value)) continue
      seen.add(name)
      result.push([name, value])
   }
   return result
}

function serialize(node: SvgNode, isRoot: boolean): string | null {
   if (!ALLOWED_ELEMENTS.has(node.tag)) return null
   const attrs = sanitizeAttrs(node)
   if (isRoot) {
      /* The SVG namespace URI is an identifier, not a fetched URL, and
         must keep its canonical http form. */
      // eslint-disable-next-line unicorn/prefer-https -- namespace identifier
      attrs.unshift(['xmlns', 'http://www.w3.org/2000/svg'])
      if (!attrs.some(([name]) => name === 'viewBox')) {
         const width = attrs.find(([name]) => name === 'width')?.[1]
         const height = attrs.find(([name]) => name === 'height')?.[1]
         const w = Number.parseFloat(width ?? '')
         const h = Number.parseFloat(height ?? '')
         if (Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0) {
            attrs.push(['viewBox', `0 0 ${w} ${h}`])
         } else {
            attrs.push(['viewBox', '0 0 24 24'])
         }
      }
      /* Icons inherit size from their container. */
      for (let i = attrs.length - 1; i >= 0; i--) {
         if (attrs[i][0] === 'width' || attrs[i][0] === 'height') {
            attrs.splice(i, 1)
         }
      }
   }
   const attrText = attrs
      .map(([name, value]) => ` ${name}="${escapeAttr(value)}"`)
      .join('')
   const inner = node.children
      .map((child) => {
         if (typeof child === 'string') {
            /* Text only survives inside title/desc (accessibility labels). */
            return node.tag === 'title' || node.tag === 'desc'
               ? escapeText(child.trim())
               : ''
         }
         return serialize(child, false) ?? ''
      })
      .join('')
   if (!inner) return `<${node.tag}${attrText}/>`
   return `<${node.tag}${attrText}>${inner}</${node.tag}>`
}

export interface SanitizedSvg {
   svg: string
   viewBox: string
   bytes: number
}

export function sanitizeSvg(input: string): SanitizedSvg {
   const bytes = new TextEncoder().encode(input).length
   if (bytes === 0) throw new SvgSanitizeError('EMPTY')
   if (bytes > MAX_SVG_BYTES) throw new SvgSanitizeError('TOO_LARGE')
   const root = new Parser(input.trim()).parseDocument()
   const svg = serialize(root, true)
   if (!svg) throw new SvgSanitizeError('ROOT_NOT_SVG')
   const hasShape =
      /<(path|circle|ellipse|rect|line|polyline|polygon)[\s/>]/.test(svg)
   if (!hasShape) throw new SvgSanitizeError('NO_SHAPES')
   const viewBox = /viewBox="([^"]*)"/.exec(svg)?.[1] ?? '0 0 24 24'
   return { svg, viewBox, bytes: new TextEncoder().encode(svg).length }
}
