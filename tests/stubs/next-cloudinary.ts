import { createElement, useEffect } from 'react'
import { vi } from 'vitest'

/**
 * Cloudinary's upload widget needs a third-party script. The double renders the
 * trigger children with a no-op `open`, and remembers the `onSuccess` callbacks of
 * every mounted widget so a test can simulate a finished upload. `onSuccess`
 * keeps the historical "last mounted wins" behaviour; `successes` lists every
 * mounted widget (mount order), which matters for forms with several uploaders.
 */
export const uploadWidget = vi.fn()
export const widgetState: {
   onSuccess?: (result?: unknown) => void | Promise<void>
   successes: ((result?: unknown) => void | Promise<void>)[]
   opens: number
   options?: { multiple?: boolean }
} = {
   successes: [],
   opens: 0,
}

const open = () => {
   widgetState.opens += 1
   uploadWidget()
}

export const CldUploadWidget = (props: {
   children?: (args: { open: () => void }) => unknown
   onSuccess?: (result?: unknown) => void | Promise<void>
   options?: { multiple?: boolean }
}) => {
   const { onSuccess } = props

   useEffect(() => {
      if (!onSuccess) return

      widgetState.options = props.options
      widgetState.successes.push(onSuccess)
      widgetState.onSuccess = onSuccess

      return () => {
         const index = widgetState.successes.lastIndexOf(onSuccess)
         if (index !== -1) widgetState.successes.splice(index, 1)
      }
   }, [onSuccess, props.options])

   return props.children ? props.children({ open }) : null
}

export const widgetStateSuccessAll = async (result: unknown) => {
   await Promise.all(
      widgetState.successes.map((callback) => Promise.resolve(callback(result)))
   )
}

export const CldImage = (props: { alt?: string } & Record<string, unknown>) =>
   createElement('img', { alt: props.alt ?? 'cloudinary', ...props })
