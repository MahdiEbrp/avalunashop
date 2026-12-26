import ConsCard from '@/components/native/mdx/ConsCard'
import ProsCard from '@/components/native/mdx/ProsCard'
import Step from '@/components/native/mdx/Step'
import Image from 'next/image'

type MDXImageProps = Readonly<{
   alt: string
   src: string
}>

type CalloutProps = Readonly<{
   emoji: React.ReactNode
   children: React.ReactNode
}>

function MDXImage({ alt, src }: MDXImageProps) {
   return (
      <div className="relative my-6 aspect-video w-full">
         <Image
            alt={alt}
            className="rounded-lg object-contain"
            src={src}
            fill
            sizes="(min-width: 1000px) 30vw, 50vw"
         />
      </div>
   )
}

function Callout({ emoji, children }: CalloutProps) {
   return (
      <div className="my-8 flex rounded-lg bg-muted p-4">
         <div className="mr-4 flex w-4 items-center">{emoji}</div>
         <div className="w-full">{children}</div>
      </div>
   )
}

function Header({ title }: Readonly<{ title: string }>) {
   return (
      <h2 className="mt-8 scroll-m-20 text-2xl font-semibold tracking-normal">
         {title}
      </h2>
   )
}

/* Plain markdown elements need explicit styles: Tailwind preflight
   resets headings and lists, and no typography/prose plugin is
   installed, so unmapped h2/ul rendered identical to body text. */
type ElementProps = Readonly<{
   children?: React.ReactNode
}>

export interface ArticleHeading {
   id: string
   text: string
   level: 2 | 3
}

function slugifyHeading(text: string, fallback: string) {
   const slug = text
      .trim()
      .toLowerCase()
      .replaceAll(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-/, '')
      .replace(/-$/, '')
   return slug || fallback
}

/* Headings are extracted from the MDX source before compiling so the
   table of contents and the rendered headings share stable ids.
   Persian text slugifies to readable ids; duplicates get a suffix. */
function parseHeadingLine(line: string) {
   let level: 2 | 3
   if (line.startsWith('### ')) level = 3
   else if (line.startsWith('## ')) level = 2
   else return null
   let raw = line.slice(level + 1).trim()
   while (raw.endsWith('#')) raw = raw.slice(0, -1).trimEnd()
   const text = raw.replaceAll(/[*_`]/g, '').trim()
   return text ? { level, text } : null
}

export function extractHeadings(source: string): ArticleHeading[] {
   const headings: ArticleHeading[] = []
   const used = new Set<string>()
   let inFence = false

   for (const line of source.split('\n')) {
      if (line.trimStart().startsWith('```')) {
         inFence = !inFence
         continue
      }
      if (inFence) continue
      const parsed = parseHeadingLine(line)
      if (!parsed) continue
      const { level, text } = parsed
      const base = slugifyHeading(text, `section-${headings.length + 1}`)
      let id = base
      let suffix = 2
      while (used.has(id)) {
         id = `${base}-${suffix}`
         suffix += 1
      }
      used.add(id)
      headings.push({ id, text, level })
   }
   return headings
}

function H2({
   children,
   id,
}: Readonly<{ children?: React.ReactNode; id?: string }>) {
   return (
      <h2
         id={id}
         className="mb-3 mt-10 scroll-mt-28 text-2xl font-bold leading-snug text-foreground"
      >
         {children}
      </h2>
   )
}

function H3({
   children,
   id,
}: Readonly<{ children?: React.ReactNode; id?: string }>) {
   return (
      <h3
         id={id}
         className="mb-2 mt-8 scroll-mt-28 text-xl font-semibold leading-snug text-foreground"
      >
         {children}
      </h3>
   )
}

function Paragraph({ children }: ElementProps) {
   return <p className="my-4 text-base leading-9">{children}</p>
}

function UnorderedList({ children }: ElementProps) {
   return (
      <ul className="my-4 list-disc space-y-2 ps-6 marker:text-primary">
         {children}
      </ul>
   )
}

function OrderedList({ children }: ElementProps) {
   return (
      <ol className="my-4 list-decimal space-y-2 ps-6 marker:font-semibold marker:text-primary">
         {children}
      </ol>
   )
}

function ListItem({ children }: ElementProps) {
   return <li className="leading-8">{children}</li>
}

function Blockquote({ children }: ElementProps) {
   return (
      <blockquote className="my-6 rounded-e-lg border-s-4 border-primary/40 bg-muted/50 px-4 py-2 text-muted-foreground">
         {children}
      </blockquote>
   )
}

function Anchor({
   children,
   href,
}: Readonly<{ children?: React.ReactNode; href?: string }>) {
   return (
      <a
         className="font-medium text-primary underline underline-offset-4"
         href={href}
      >
         {children}
      </a>
   )
}

function HorizontalRule() {
   return <hr className="my-8 border-border" />
}

/* Render order matches source order, so headings consume their
   extracted ids sequentially. A fresh map is created per article. */
export function createMDXComponents(headings: ArticleHeading[]) {
   let index = 0
   const nextId = () => headings[index++]?.id

   return {
      MDXImage,
      Callout,
      ConsCard,
      ProsCard,
      Step,
      Header,
      h2: (props: ElementProps) => <H2 {...props} id={nextId()} />,
      h3: (props: ElementProps) => <H3 {...props} id={nextId()} />,
      p: Paragraph,
      ul: UnorderedList,
      ol: OrderedList,
      li: ListItem,
      blockquote: Blockquote,
      a: Anchor,
      hr: HorizontalRule,
   }
}

const MDXComponents = createMDXComponents([])

export default MDXComponents
