'use client'

import { ButtonBase } from '@/components/ui/button-base'
import { PERSIAN_FORMAT_LOCALE } from '@/lib/runtime-contracts'
import { cn } from '@/lib/utils'
import { CheckIcon, CircleAlertIcon } from 'lucide-react'
import * as React from 'react'

/** The three states a step can be in, plus the two the user cannot reach yet. */
const STEP_STATE = {
   complete: 'complete',
   current: 'current',
   error: 'error',
   todo: 'todo',
   locked: 'locked',
} as const
const CENTER_OFFSET_DIVISOR = 2
const ARIA_CURRENT_STEP = 'step'
const nf = new Intl.NumberFormat(PERSIAN_FORMAT_LOCALE)
export type StepState = (typeof STEP_STATE)[keyof typeof STEP_STATE]

export interface StepperStep {
   id: string
   label: string
}

export interface WizardStepperProps {
   steps: readonly StepperStep[]
   /** Index of the step on screen. */
   current: number
   /** Which of the earlier steps still have an error, by step id. */
   errors?: Record<string, boolean>
   /**
    * Called when a step is clicked. The caller decides whether the jump is
    * allowed — the stepper only refuses to *look* clickable when it is not.
    */
   onSelect: (index: number) => void
   /** Ids reachable right now: everything at or before the furthest step visited. */
   reachable: (index: number) => boolean
   label: string
   className?: string
}

/**
 * The wizard's progress rail.
 *
 * It used to let you click any pill at any time, which meant you could jump to
 * «بازبینی» on an empty form and only find out what was missing when publishing
 * failed. Forward jumps are now gated on the steps before them validating;
 * backward jumps are always free, because going back to check something is the
 * whole reason a stepper exists.
 *
 * It sticks to the top of the scroll container, so on a phone — where the form
 * is taller than the screen and the stepper would otherwise scroll away — you
 * can still tell where you are.
 */
export function WizardStepper({
   steps,
   current,
   errors = {},
   onSelect,
   reachable,
   label,
   className,
}: Readonly<WizardStepperProps>) {
   const listRef = React.useRef<HTMLOListElement>(null)

   /* Keep the active pill in view when the list scrolls horizontally on a
      narrow screen. `scrollIntoView` would also yank the page vertically, and
      a smooth scroll here fights the `prefers-reduced-motion` rule, so this
      assigns `scrollLeft` directly. */
   React.useEffect(() => {
      const list = listRef.current
      const active = list?.children[current] as HTMLElement | undefined
      if (!list || !active) return

      list.scrollLeft =
         active.offsetLeft -
         list.offsetWidth / CENTER_OFFSET_DIVISOR +
         active.offsetWidth / CENTER_OFFSET_DIVISOR
   }, [current])

   return (
      <nav
         aria-label={label}
         className={cn(
            /* `top-0`, not the old `top-14`: the shell's `<main>` is now the
               scroll container, so its top edge already sits below the 56px
               topbar. The negative inline margins still bleed the bar to the
               full width of that container, canceling the gutter `main` adds. */
            /* `min-w-0`: as a grid/flex item the nav's automatic minimum
               is the pills' min-content, which would force its parent
               track wider than a phone screen instead of letting the
               list below scroll. */
            'bg-background/85 sticky top-0 z-20 -mx-4 min-w-0 border-b border-border px-4 py-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8',
            className
         )}
      >
         <ol
            ref={listRef}
            className="scrollbar-none flex w-full max-w-full min-w-0 items-center gap-1 overflow-x-auto"
         >
            {steps.map((step, index) => {
               const state = stateOf(index, current, errors[step.id] === true)
               const canJump = reachable(index)

               return (
                  <li
                     key={step.id}
                     className="flex shrink-0 items-center gap-1"
                  >
                     {index > 0 ? (
                        <span
                           aria-hidden
                           className={cn(
                              'mx-0.5 h-px w-4 sm:w-6',
                              state === STEP_STATE.todo ||
                                 state === STEP_STATE.locked
                                 ? 'bg-border'
                                 : 'bg-foreground/20'
                           )}
                        />
                     ) : null}
                     <ButtonBase
                        type="button"
                        aria-current={
                           state === STEP_STATE.current
                              ? ARIA_CURRENT_STEP
                              : undefined
                        }
                        aria-disabled={canJump ? undefined : true}
                        disabled={!canJump}
                        onClick={() => {
                           onSelect(index)
                        }}
                        className={cn(
                           'group flex items-center gap-1.5 rounded-sm px-1.5 py-1 text-xs transition-colors sm:px-2',
                           canJump
                              ? 'hover:bg-secondary'
                              : 'cursor-not-allowed',
                           state === STEP_STATE.current &&
                              'bg-secondary font-semibold',
                           state === STEP_STATE.error && 'text-destructive',
                           state === STEP_STATE.todo ||
                              state === STEP_STATE.locked
                              ? 'text-muted-foreground'
                              : 'text-foreground'
                        )}
                     >
                        <StepGlyph index={index} state={state} />
                        <span className="whitespace-nowrap">{step.label}</span>
                     </ButtonBase>
                  </li>
               )
            })}
         </ol>
      </nav>
   )
}

function stateOf(index: number, current: number, hasError: boolean): StepState {
   if (index === current) return STEP_STATE.current
   if (hasError) return STEP_STATE.error
   if (index < current) return STEP_STATE.complete
   return STEP_STATE.todo
}

/** The number, or a check once done, or a warning when it blocks. */
function StepGlyph({
   index,
   state,
}: Readonly<{ index: number; state: StepState }>) {
   if (state === STEP_STATE.error) {
      return (
         <CircleAlertIcon
            className="text-destructive size-3.5 shrink-0"
            aria-hidden
         />
      )
   }

   if (state === STEP_STATE.complete) {
      return (
         <span className="bg-primary text-primary-foreground grid size-5 shrink-0 place-items-center rounded-full">
            <CheckIcon className="size-3" aria-hidden />
         </span>
      )
   }

   return (
      <span
         aria-hidden
         className={cn(
            'grid size-5 shrink-0 place-items-center rounded-full text-xs tabular-nums',
            state === STEP_STATE.current
               ? 'bg-primary text-primary-foreground'
               : 'bg-secondary text-muted-foreground'
         )}
      >
         {nf.format(index + 1)}
      </span>
   )
}
