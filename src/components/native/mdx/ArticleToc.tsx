'use client'

import type { ArticleHeading } from '@/components/native/mdx/MDXComponents'
import { useEffect, useState } from 'react'

export default function ArticleToc({
   headings,
   title,
}: Readonly<{ headings: ArticleHeading[]; title: string }>) {
   const [activeId, setActiveId] = useState<string | null>(null)

   useEffect(() => {
      const elements = headings
         .map((heading) =>
            document.querySelector<HTMLElement>(
               `[id="${CSS.escape(heading.id)}"]`
            )
         )
         .filter((element): element is HTMLElement => element !== null)
      if (elements.length === 0) return

      const observer = new IntersectionObserver(
         (entries) => {
            for (const entry of entries) {
               if (entry.isIntersecting) {
                  setActiveId(entry.target.id)
               }
            }
         },
         { rootMargin: '-96px 0px -70% 0px' }
      )
      for (const element of elements) observer.observe(element)
      return () => {
         observer.disconnect()
      }
   }, [headings])

   const jumpTo = (event: React.MouseEvent, id: string) => {
      const target = document.querySelector(`[id="${CSS.escape(id)}"]`)
      if (!target) return
      event.preventDefault()
      target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      globalThis.history.replaceState(null, '', `#${id}`)
      setActiveId(id)
   }

   return (
      <nav
         aria-label={title}
         className="rounded-2xl border border-border/60 bg-card p-4 shadow-sm"
      >
         <p className="mb-2 px-2 text-sm font-bold">{title}</p>
         <ul>
            {headings.map((heading) => (
               <li key={heading.id}>
                  <a
                     href={`#${heading.id}`}
                     onClick={(event) => {
                        jumpTo(event, heading.id)
                     }}
                     aria-current={
                        activeId === heading.id ? 'location' : undefined
                     }
                     className={`flex min-h-10 items-center rounded-lg px-2 py-1.5 text-sm leading-6 transition-colors hover:bg-accent hover:text-accent-foreground ${
                        heading.level === 3 ? 'ps-6' : ''
                     } ${
                        activeId === heading.id
                           ? 'bg-accent font-semibold text-accent-foreground'
                           : 'text-muted-foreground'
                     }`}
                  >
                     {heading.text}
                  </a>
               </li>
            ))}
         </ul>
      </nav>
   )
}
