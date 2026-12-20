# UI controls lint rule

`design-system/no-native-controls` is an error for all TypeScript/TSX files under `src` in `eslint.config.mjs`.

- Use `Button` for standard actions and `ButtonBase` only when the action has a bespoke visual treatment (such as a carousel arrow or navigation tab).
- Use `Input` or `ControlInput` for inputs. `ControlInput` preserves the form behavior of checkbox, radio, file, color and hidden types without imposing text-field sizing. Use `SelectField` where a form needs native `<option>` values and `onChange`; use the Radix `Select` components for custom menus. Use `Textarea` or `ControlTextarea` for longer text.
- Use `ConfirmDialog` (admin) or an app dialog/toast in place of browser `alert`, `confirm`, and `prompt`. The rule does not prohibit HTML `<dialog>`.
- Raw JSX `<button>`, `<input>`, `<select>`, and `<textarea>` may only be rendered *inside the listed design-system primitives*; the linter allows this in their implementation files, not in their consumers. Browser message-box calls are never exempt.

The rule is AST-based, so comments and strings that mention these tags do not count as controls. Its behavior is covered in `tests/unit/scripts/no-native-controls.test.ts`; the form semantics of the new boundaries are covered in `tests/unit/components/native-control-boundaries.test.tsx`. Run `npm run lint` to check the entire UI.
