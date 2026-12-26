'use client'

import type { ReactNode } from 'react'

/**
 * The editor's small markdown toolkit: toolbar insertions and a safe
 * preview renderer.
 *
 * The storefront renders MDX on the server; pulling that pipeline into
 * the admin bundle for a preview would be heavy and would execute the
 * same component mapping authors are not supposed to rely on while
 * drafting. This renderer covers what the toolbar can produce —
 * headings, paragraphs, lists, quotes, bold, italic, code and links —
 * and builds React elements directly, so author input is never injected
 * as HTML. Link targets are allowlisted the same way the storefront
 * treats banner hrefs: web, mail and site-relative only.
 */

export type MarkdownAction =
   'heading' | 'bold' | 'italic' | 'list' | 'quote' | 'link'

export interface MarkdownEdit {
   content: string
   selectionStart: number
   selectionEnd: number
}

const BOLD_MARK = '**' as const
const ITALIC_MARK = '*' as const
const HEADING_PREFIX = '## ' as const
const LIST_PREFIX = '- ' as const
const QUOTE_PREFIX = '> ' as const
const LINK_PLACEHOLDER = 'https://' as const
const FALLBACK_TEXT = 'متن' as const
const WORDS_PER_MINUTE = 200

function wrapSelection(
   content: string,
   start: number,
   end: number,
   mark: string
): MarkdownEdit {
   const selected = content.slice(start, end) || FALLBACK_TEXT
   const next =
      content.slice(0, start) + mark + selected + mark + content.slice(end)
   return {
      content: next,
      selectionStart: start + mark.length,
      selectionEnd: start + mark.length + selected.length,
   }
}

function prefixLines(
   content: string,
   start: number,
   end: number,
   prefix: string
): MarkdownEdit {
   const lineStart = content.lastIndexOf('\n', start - 1) + 1
   const block = content.slice(lineStart, end)
   const prefixed = block
      .split('\n')
      .map((line) => (line.startsWith(prefix) ? line : prefix + line))
      .join('\n')
   return {
      content: content.slice(0, lineStart) + prefixed + content.slice(end),
      selectionStart: lineStart + prefix.length,
      selectionEnd: lineStart + prefixed.length,
   }
}

/** Apply one toolbar action to the current selection. Pure, so the
 *  insertion rules are unit-testable without a textarea. */
export function applyMarkdown(
   content: string,
   start: number,
   end: number,
   action: MarkdownAction
): MarkdownEdit {
   switch (action) {
      case 'bold': {
         return wrapSelection(content, start, end, BOLD_MARK)
      }
      case 'italic': {
         return wrapSelection(content, start, end, ITALIC_MARK)
      }
      case 'heading': {
         return prefixLines(content, start, start, HEADING_PREFIX)
      }
      case 'list': {
         return prefixLines(content, start, end, LIST_PREFIX)
      }
      case 'quote': {
         return prefixLines(content, start, end, QUOTE_PREFIX)
      }
      case 'link': {
         const selected = content.slice(start, end) || FALLBACK_TEXT
         const inserted = `[${selected}](${LINK_PLACEHOLDER})`
         const urlStart = start + selected.length + 3
         return {
            content: content.slice(0, start) + inserted + content.slice(end),
            selectionStart: urlStart,
            selectionEnd: urlStart + LINK_PLACEHOLDER.length,
         }
      }
   }
}

export function countWords(content: string): number {
   const words = content.trim().split(/\s+/u).filter(Boolean)
   return content.trim() ? words.length : 0
}

export function readingMinutes(content: string): number {
   const words = countWords(content)
   return words === 0 ? 0 : Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
}

const SAFE_HREF = /^(https?:\/\/|mailto:|\/)/u
const INLINE_PATTERN =
   // eslint-disable-next-line sonarjs/super-linear-regex -- bounded inline marks on one paragraph; alternatives are anchored by their delimiters
   /(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`|\[[^\]]+\]\([^)\s]+\))/gu

function renderInline(text: string, keyPrefix: string): ReactNode[] {
   return text.split(INLINE_PATTERN).map((part, index) => {
      const key = `${keyPrefix}-${index}`
      if (part.startsWith(BOLD_MARK) && part.endsWith(BOLD_MARK))
         return <strong key={key}>{part.slice(2, -2)}</strong>
      if (
         part.startsWith(ITALIC_MARK) &&
         part.endsWith(ITALIC_MARK) &&
         part.length > 2
      )
         return <em key={key}>{part.slice(1, -1)}</em>
      if (part.startsWith('`') && part.endsWith('`'))
         return (
            <code
               key={key}
               className="rounded bg-muted px-1 py-0.5 text-sm"
               dir="ltr"
            >
               {part.slice(1, -1)}
            </code>
         )
      const linkEnd = part.indexOf('](')
      if (part.startsWith('[') && part.endsWith(')') && linkEnd > 0) {
         const label = part.slice(1, linkEnd)
         const href = part.slice(linkEnd + 2, -1)
         return SAFE_HREF.test(href) ? (
            <a
               key={key}
               href={href}
               className="font-medium text-primary underline underline-offset-4"
               target="_blank"
               rel="noreferrer"
            >
               {label}
            </a>
         ) : (
            <span key={key}>{label}</span>
         )
      }
      return <span key={key}>{part}</span>
   })
}

type PreviewBlock =
   | { kind: 'heading'; level: number; text: string }
   | { kind: 'paragraph'; text: string }
   | { kind: 'list'; ordered: boolean; items: string[] }
   | { kind: 'quote'; text: string }
   | { kind: 'rule' }

const HEADING_LINE = /^(#{1,3}) (\S.*)$/u
const LIST_LINE = /^[-*] (\S.*)$/u
const ORDERED_LINE = /^\d+[.)] (\S.*)$/u
const RULE_LINE = /^(-{3,}|\*{3,})$/u

function listPatternFor(line: string): RegExp | null {
   if (LIST_LINE.test(line)) return LIST_LINE
   if (ORDERED_LINE.test(line)) return ORDERED_LINE
   return null
}

/** Consume consecutive lines matching `pattern` from `start`. */
function collectRun(
   lines: string[],
   start: number,
   pattern: RegExp
): { items: string[]; next: number } {
   const items: string[] = []
   let index = start
   while (index < lines.length) {
      const match = pattern.exec(lines[index].trim())
      if (!match) break
      items.push(match[1].trim())
      index += 1
   }
   return { items, next: index }
}

function collectQuote(
   lines: string[],
   start: number
): { text: string; next: number } {
   const quoted: string[] = []
   let index = start
   while (
      index < lines.length &&
      lines[index].trim().startsWith(QUOTE_PREFIX)
   ) {
      quoted.push(lines[index].trim().slice(QUOTE_PREFIX.length).trim())
      index += 1
   }
   return { text: quoted.join(' '), next: index }
}

/**
 * Line-based block parsing. Authors write a heading, press Enter once
 * and keep typing the paragraph — block-splitting on blank lines alone
 * glued `## تیتر` to its paragraph and rendered both literally, which
 * is exactly what the first real post did in production. A heading,
 * list item, quote or rule line therefore always starts its own block,
 * with or without a blank line before it.
 */
function parsePreviewBlocks(content: string): PreviewBlock[] {
   const blocks: PreviewBlock[] = []
   let paragraph: string[] = []
   const flushParagraph = () => {
      if (paragraph.length > 0)
         blocks.push({ kind: 'paragraph', text: paragraph.join(' ') })
      paragraph = []
   }
   const lines = content.split('\n')
   let index = 0
   while (index < lines.length) {
      const line = lines[index].trim()
      index += 1
      if (!line) {
         flushParagraph()
         continue
      }
      const heading = HEADING_LINE.exec(line)
      if (heading) {
         flushParagraph()
         blocks.push({
            kind: 'heading',
            level: heading[1].length,
            text: heading[2].trim(),
         })
         continue
      }
      if (RULE_LINE.test(line)) {
         flushParagraph()
         blocks.push({ kind: 'rule' })
         continue
      }
      const listPattern = listPatternFor(line)
      if (listPattern) {
         flushParagraph()
         const run = collectRun(lines, index - 1, listPattern)
         blocks.push({
            kind: 'list',
            ordered: listPattern === ORDERED_LINE,
            items: run.items,
         })
         index = run.next
         continue
      }
      if (line.startsWith(QUOTE_PREFIX)) {
         flushParagraph()
         const quote = collectQuote(lines, index - 1)
         blocks.push({ kind: 'quote', text: quote.text })
         index = quote.next
         continue
      }
      paragraph.push(line)
   }
   flushParagraph()
   return blocks
}

/** Safe block preview: headings, lists, quotes, rules and paragraphs. */
export function BlogMarkdownPreview({
   content,
}: Readonly<{ content: string }>) {
   const blocks = parsePreviewBlocks(content)
   return (
      <div className="space-y-4 text-base leading-9">
         {blocks.map((block, blockIndex) => {
            const key = `block-${blockIndex}`
            if (block.kind === 'heading') {
               const text = renderInline(block.text, key)
               if (block.level === 1)
                  return (
                     <h2 key={key} className="text-2xl font-bold leading-10">
                        {text}
                     </h2>
                  )
               if (block.level === 2)
                  return (
                     <h3 key={key} className="text-xl font-bold leading-9">
                        {text}
                     </h3>
                  )
               return (
                  <h4 key={key} className="text-lg font-bold leading-8">
                     {text}
                  </h4>
               )
            }
            if (block.kind === 'rule')
               return <hr key={key} className="border-border" />
            if (block.kind === 'quote')
               return (
                  <blockquote
                     key={key}
                     className="border-s-4 border-primary/40 bg-muted/50 px-4 py-2 text-muted-foreground"
                  >
                     {renderInline(block.text, key)}
                  </blockquote>
               )
            if (block.kind === 'list') {
               const items = block.items.map((item, itemIndex) => (
                  <li key={`${key}-${itemIndex}`}>
                     {renderInline(item, `${key}-${itemIndex}`)}
                  </li>
               ))
               return block.ordered ? (
                  <ol key={key} className="list-decimal space-y-1 ps-6">
                     {items}
                  </ol>
               ) : (
                  <ul key={key} className="list-disc space-y-1 ps-6">
                     {items}
                  </ul>
               )
            }
            return <p key={key}>{renderInline(block.text, key)}</p>
         })}
      </div>
   )
}
