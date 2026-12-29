import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

/**
 * Radix Select interactions for jsdom.
 *
 * A Radix select is not a native `<select>`: `fireEvent.change` on the
 * trigger does nothing, and the options only exist in the DOM once the
 * listbox is open. Radix also locks body pointer-events while open, which
 * jsdom cannot recompute — hence `pointerEventsCheck: 0`.
 */
export const radixUser = () => userEvent.setup({ pointerEventsCheck: 0 })

type RadixUser = ReturnType<typeof radixUser>

/** Open a Radix select by its combobox trigger and return the option. */
export async function openRadixOption(
   user: RadixUser,
   trigger: HTMLElement,
   optionName: string | RegExp
): Promise<HTMLElement> {
   await user.click(trigger)
   return screen.findByRole('option', { name: optionName })
}

/** Open a Radix select and pick the named option. */
export async function chooseRadixOption(
   user: RadixUser,
   trigger: HTMLElement,
   optionName: string | RegExp
): Promise<void> {
   await user.click(await openRadixOption(user, trigger, optionName))
}
