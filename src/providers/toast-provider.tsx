'use client'

import { Toaster } from 'react-hot-toast'

/**
 * Toasts read the popover tokens, so they follow the theme like every other
 * floating surface. react-hot-toast's defaults are a fixed white card with
 * near-black text: readable in the dark theme, but a bright slab over a dark
 * page — and the one surface that ignored the picker entirely.
 *
 * The values go through `style` because the library's own inline styles win
 * over any className; CSS variables keep them token-driven and let a theme
 * switch restyle a toast that is already on screen.
 */
export const ToastProvider = () => {
   return (
      <Toaster
         toastOptions={{
            style: {
               background: 'hsl(var(--popover))',
               color: 'hsl(var(--popover-foreground))',
               border: '1px solid hsl(var(--border))',
            },
         }}
      />
   )
}
