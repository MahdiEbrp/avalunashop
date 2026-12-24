import eslintComments from '@eslint-community/eslint-plugin-eslint-comments'
import shadcn from '@shadcn/lint'
import next from 'eslint-config-next/core-web-vitals'
import importX from 'eslint-plugin-import-x'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import noSecrets from 'eslint-plugin-no-secrets'
import security from 'eslint-plugin-security'
import sonarjs from 'eslint-plugin-sonarjs'
import unicorn from 'eslint-plugin-unicorn'
import tseslint from 'typescript-eslint'

import { magicNumbersPolicy } from './scripts/eslint-rules/magic-numbers-policy.mjs'
import noHardcodedRuntimeText from './scripts/eslint-rules/no-hardcoded-runtime-text.mjs'
import noNativeControls from './scripts/eslint-rules/no-native-controls.mjs'

/**
 * Single lint config for the whole repository.
 *
 *   1. Next.js / React / TypeScript rules   (eslint-config-next)
 *   2. Design-system rules                  (@shadcn/lint — all 6 rules enabled)
 *   3. typescript-eslint strict  (strictTypeChecked + stylisticTypeChecked)
 *   4. unicorn / sonarjs / import-x / jsx-a11y strict / eslint-comments / secret + security guards
 *
 * The app is a single package: the admin panel lives at src/app/admin, so one
 * pass covers storefront + admin.
 */

/* Everything is linted with type information. `projectService` resolves the one
   tsconfig at the repo root automatically. */
const TS_FILES = ['**/*.{ts,tsx}']
const hardcodePlugin = {
   rules: { 'no-runtime-text': noHardcodedRuntimeText },
}
const typed = [
   /* One program for the whole repository, `tests` included.
      `tsconfig.lint.json` already listed `src/**` alongside `tests/**`, so the
      old split — `projectService` for the app and a second `project` for the
      tests — built two overlapping programs over ~3,000 files each and paid for
      the generated Prisma types twice. Pointing every lintable file at the one
      config halves that, and it is why `npm run lint` no longer takes half an
      hour on a two-core box. */
   {
      files: TS_FILES,
      languageOptions: {
         parserOptions: {
            projectService: false,
            project: './tsconfig.lint.json',
            tsconfigRootDir: import.meta.dirname,
         },
      },
   },
]

const config = [
   ...next,
   {
      ignores: [
         '**/node_modules/**',
         '**/.next/**',
         '**/src/generated/**',
         '**/*.config.{js,mjs,ts}',
         '**/next-env.d.ts',
         '**/coverage/**',
      ],
   },

   /* Direct browser controls are forbidden throughout the UI. Only the
      reusable primitives may render the underlying HTML elements; browser
      alert/confirm/prompt are forbidden even inside primitives. */
   {
      files: ['src/**/*.{ts,tsx}'],
      plugins: {
         'design-system': { rules: { 'no-native-controls': noNativeControls } },
         hardcodes: hardcodePlugin,
      },
      rules: { 'design-system/no-native-controls': 'error' },
   },
   {
      files: [
         'src/components/ui/button.tsx',
         'src/components/ui/button-base.tsx',
         'src/components/ui/control-input.tsx',
         'src/components/ui/control-textarea.tsx',
         'src/components/ui/input.tsx',
         'src/components/ui/select-field.tsx',
         'src/components/ui/textarea.tsx',
         'src/components/admin/ui/button.tsx',
         'src/components/admin/ui/input.tsx',
      ],
      rules: {
         'design-system/no-native-controls': [
            'error',
            { allowPrimitiveMarkup: true },
         ],
      },
   },

   /* Phase 1: every shared UI primitive plus three migrated consumers.
      Extend this scope by directory as each phase is completed. The remaining
      source tree still fails lint:hardcodes:all; there is no hidden baseline. */
   {
      files: [
         'src/components/ui/**/*.{ts,tsx}',
         'src/components/admin/shared/wizard-stepper.tsx',
         'src/lib/storefront-constants.ts',
         'src/components/content/contact-details.tsx',
         'src/components/content/contact-inquiry-form.tsx',
         'src/components/content/content-icon.tsx',
         'src/components/content/content-menu.tsx',
         'src/components/content/content-preview.tsx',
         'src/components/content/content-provider.tsx',
         'src/components/content/icon-picker.tsx',
         'src/components/content/link-picker.tsx',
         'src/components/layout/back-to-top-button.tsx',
         'src/components/layout/address-modal.tsx',
         'src/components/layout/app-install-banner.tsx',
         'src/components/layout/cart-button.tsx',
         'src/components/layout/footer-link-groups.tsx',
         'src/components/layout/footer.tsx',
         'src/components/layout/header.tsx',
         'src/components/layout/location-selector.tsx',
         'src/components/layout/logo.tsx',
         'src/components/layout/promo-top-banner.tsx',
         'src/components/layout/search-suggestions.tsx',
         'src/components/home/amazing-offers-section.tsx',
         'src/components/home/banner-image.tsx',
         'src/components/home/category-artwork.tsx',
         'src/components/home/category-grid.tsx',
         'src/components/home/mag-section.tsx',
         'src/components/product/breadcrumb.tsx',
         'src/components/product/delivery-tag.tsx',
         'src/components/product/discount-badge.tsx',
         'src/components/product/expert-review-section.tsx',
         'src/components/product/key-specs-summary.tsx',
      ],
      rules: {
         'hardcodes/no-runtime-text': 'error',
         '@typescript-eslint/no-magic-numbers': ['error', magicNumbersPolicy],
      },
   },

   /* Phase 2c: fully migrated modules from the 227-file contract sweep.
      The other touched files still have findings in the full audit; only
      clean files enter ordinary lint. No baseline is applied. */
   {
      files: [
         'src/lib/runtime-contracts.ts',
         'src/app/(store)/(routes)/cart/page.tsx',
         'src/app/(store)/(routes)/products/[productId]/components/product-extras.tsx',
         'src/app/admin/(dashboard)/payments/[paymentId]/page.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/variant-axes.tsx',
         'src/app/admin/(dashboard)/users/new/page.tsx',
         'src/app/admin/(dashboard)/users/owners/new/page.tsx',
         'src/app/api/auth/policy/route.ts',
         'src/app/api/install/status/route.ts',
         'src/app/not-found.tsx',
         'src/components/admin/modals/alert-modal.tsx',
         'src/components/admin/shared/media-field.tsx',
         'src/components/admin/theme-picker.tsx',
         'src/components/admin/ui/dialog.tsx',
         'src/components/modals/alert-modal.tsx',
         'src/components/native/mdx/ConsCard.tsx',
         'src/components/native/mdx/ProsCard.tsx',
         'src/components/product/variant-purchase.tsx',
      ],
      rules: {
         'hardcodes/no-runtime-text': 'error',
         '@typescript-eslint/no-magic-numbers': ['error', magicNumbersPolicy],
      },
   },

   /* Phase 3: 200 fully migrated source modules. No baseline: each file below
      passes both hardcode rules before entering ordinary lint. */
   {
      files: [
         'src/actions/get-graph-revenue.ts',
         'src/app/(store)/(routes)/about/page.tsx',
         'src/app/(store)/(routes)/cart/components/receipt.tsx',
         'src/app/(store)/(routes)/contact/page.tsx',
         'src/app/(store)/(routes)/faq/page.tsx',
         'src/app/(store)/(routes)/privacy/page.tsx',
         'src/app/(store)/(routes)/product/[productId]/[[...slug]]/page.tsx',
         'src/app/(store)/(routes)/products/[productId]/page.tsx',
         'src/app/(store)/(routes)/products/components/responsive-filters.tsx',
         'src/app/(store)/(routes)/profile/addresses/[addressId]/page.tsx',
         'src/app/(store)/(routes)/profile/edit/components/user-form.tsx',
         'src/app/(store)/(routes)/profile/page.tsx',
         'src/app/(store)/(routes)/profile/tickets/components/ticket-status-badge.tsx',
         'src/app/(store)/(routes)/returns/page.tsx',
         'src/app/(store)/(routes)/shipping/page.tsx',
         'src/app/(store)/(routes)/terms/page.tsx',
         'src/app/(store)/(routes)/wishlist/page.tsx',
         'src/app/admin/(dashboard)/(index)/page.tsx',
         'src/app/admin/(dashboard)/attributes/[attributeId]/page.tsx',
         'src/app/admin/(dashboard)/attributes/groups/page.tsx',
         'src/app/admin/(dashboard)/attributes/new/page.tsx',
         'src/app/admin/(dashboard)/attributes/page.tsx',
         'src/app/admin/(dashboard)/banners/[bannerId]/page.tsx',
         'src/app/admin/(dashboard)/banners/components/banner-form-schema.ts',
         'src/app/admin/(dashboard)/banners/page.tsx',
         'src/app/admin/(dashboard)/blogs/[slug]/page.tsx',
         'src/app/admin/(dashboard)/blogs/new/page.tsx',
         'src/app/admin/(dashboard)/brands/page.tsx',
         'src/app/admin/(dashboard)/categories/[categoryId]/page.tsx',
         'src/app/admin/(dashboard)/categories/components/parent-picker.tsx',
         'src/app/admin/(dashboard)/categories/page.tsx',
         'src/app/admin/(dashboard)/codes/page.tsx',
         'src/app/admin/(dashboard)/error.tsx',
         'src/app/admin/(dashboard)/layout.tsx',
         'src/app/admin/(dashboard)/orders/page.tsx',
         'src/app/admin/(dashboard)/payments/page.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/attribute-create-dialog.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/attribute-fields.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/lib/attribute-form-logic.ts',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/product-fulfillment-fields.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/step-organization.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/step-pricing.tsx',
         'src/app/admin/(dashboard)/products/[productId]/components/steps/step-variants.tsx',
         'src/app/admin/(dashboard)/products/[productId]/page.tsx',
         'src/app/admin/(dashboard)/products/components/bulk-bar.tsx',
         'src/app/admin/(dashboard)/products/new/page.tsx',
         'src/app/admin/(dashboard)/settings/advanced/page.tsx',
         'src/app/admin/(dashboard)/settings/auth/page.tsx',
         'src/app/admin/(dashboard)/settings/category-menu/menu-form.tsx',
         'src/app/admin/(dashboard)/settings/category-menu/page.tsx',
         'src/app/admin/(dashboard)/settings/page.tsx',
         'src/app/admin/(dashboard)/settings/shortcuts/page.tsx',
         'src/app/admin/(dashboard)/shipping/[methodId]/page.tsx',
         'src/app/admin/(dashboard)/tickets/[ticketId]/page.tsx',
         'src/app/admin/(dashboard)/tickets/page.tsx',
         'src/app/admin/(dashboard)/users/components/bulk-bar.tsx',
         'src/app/admin/(dashboard)/users/owners/[ownerId]/page.tsx',
         'src/app/admin/(dashboard)/users/page.tsx',
         'src/app/admin/login/page.tsx',
         'src/app/api/admin/attribute-groups/route.ts',
         'src/app/api/admin/attributes/[attributeId]/options/[optionId]/route.ts',
         'src/app/api/admin/attributes/[attributeId]/route.ts',
         'src/app/api/admin/attributes/route.ts',
         'src/app/api/admin/auth/credential-state/route.ts',
         'src/app/api/admin/auth/logout/route.ts',
         'src/app/api/admin/blogs/[slug]/route.ts',
         'src/app/api/admin/blogs/route.ts',
         'src/app/api/admin/brands/quick-create/route.ts',
         'src/app/api/admin/brands/route.ts',
         'src/app/api/admin/categories/quick-create/route.ts',
         'src/app/api/admin/categories/reorder/route.ts',
         'src/app/api/admin/categories/route.ts',
         'src/app/api/admin/codes/[codeId]/route.ts',
         'src/app/api/admin/codes/route.ts',
         'src/app/api/admin/contact-inquiries/[id]/route.ts',
         'src/app/api/admin/contact-inquiries/route.ts',
         'src/app/api/admin/media/[id]/replace/sign/route.ts',
         'src/app/api/admin/media/bulk/route.ts',
         'src/app/api/admin/media/purge/route.ts',
         'src/app/api/admin/media/sync/route.ts',
         'src/app/api/admin/orders/route.ts',
         'src/app/api/admin/payment-providers/[providerId]/route.ts',
         'src/app/api/admin/payment-providers/route.ts',
         'src/app/api/admin/products/[productId]/variants/route.ts',
         'src/app/api/admin/settings/route.ts',
         'src/app/api/admin/shipping-city-mappings/route.ts',
         'src/app/api/admin/tax-rates/[taxRateId]/route.ts',
         'src/app/api/admin/tax-rates/route.ts',
         'src/app/api/admin/uploads/sign/route.ts',
         'src/app/api/admin/uploads/sources/route.ts',
         'src/app/api/auth/logout/route.ts',
         'src/app/api/contact/route.ts',
         'src/app/api/install/complete/route.ts',
         'src/app/api/internal/orders/reconcile-pending/route.ts',
         'src/app/api/orders/[orderId]/refund/route.ts',
         'src/app/api/shipping-methods/route.ts',
         'src/app/api/store-settings/route.ts',
         'src/app/error.tsx',
         'src/app/install/page.tsx',
         'src/app/login/page.tsx',
         'src/app/robots.ts',
         'src/components/admin/confirm-dialog.tsx',
         'src/components/admin/dashboard/kpis.tsx',
         'src/components/admin/dashboard/needs-attention.tsx',
         'src/components/admin/dashboard/recent-activity.tsx',
         'src/components/admin/dashboard/recent-orders.tsx',
         'src/components/admin/dashboard/revenue-chart-card.tsx',
         'src/components/admin/dashboard/revenue-chart.tsx',
         'src/components/admin/dashboard/revenue-kpi-card.tsx',
         'src/components/admin/dashboard/setup-checklist.tsx',
         'src/components/admin/dashboard/skeletons.tsx',
         'src/components/admin/filters-card.tsx',
         'src/components/admin/modals/quick-create-modal.tsx',
         'src/components/admin/shared/page-surface.tsx',
         'src/components/admin/shared/product-preview-card.tsx',
         'src/components/admin/shared/readiness-checklist.tsx',
         'src/components/admin/shared/settings-layout.tsx',
         'src/components/admin/shared/stats.tsx',
         'src/components/admin/ui/badge.tsx',
         'src/components/admin/ui/data-table.tsx',
         'src/components/admin/ui/select.tsx',
         'src/components/admin/ui/separator.tsx',
         'src/components/admin/ui/status-badge.tsx',
         'src/components/admin/use-admin-logout.ts',
         'src/components/layout/auth-button.tsx',
         'src/components/layout/auth-drawer.tsx',
         'src/components/layout/category-mega-menu.tsx',
         'src/components/layout/mobile-bottom-nav.tsx',
         'src/components/layout/newsletter-form.tsx',
         'src/components/product/variant-selector.tsx',
         'src/config/site.ts',
         'src/emails/verify.tsx',
         'src/hooks/use-add-to-cart.ts',
         'src/hooks/use-auth-policy.ts',
         'src/hooks/use-local-cart.ts',
         'src/hooks/use-unsaved-changes.ts',
         'src/hooks/useAuthentication.tsx',
         'src/i18n/request.ts',
         'src/instrumentation.ts',
         'src/lib/admin-product-responses.ts',
         'src/lib/admin/access-rules.ts',
         'src/lib/admin/attribute-errors.ts',
         'src/lib/admin/blog-schema.ts',
         'src/lib/admin/blogs.ts',
         'src/lib/admin/payment-providers.ts',
         'src/lib/admin/settings-nav.ts',
         'src/lib/admin/user-detail.ts',
         'src/lib/amazing-offers.ts',
         'src/lib/attribute-groups.ts',
         'src/lib/audit.ts',
         'src/lib/blob-callback-url.ts',
         'src/lib/brand-selection.ts',
         'src/lib/cart-merge.ts',
         'src/lib/cart.ts',
         'src/lib/catalog-discovery-counts.ts',
         'src/lib/catalog.ts',
         'src/lib/category-menu-settings.ts',
         'src/lib/category-menu.ts',
         'src/lib/category-navigation.ts',
         'src/lib/category-tree.ts',
         'src/lib/contact-inquiry-schema.ts',
         'src/lib/content-tabs.ts',
         'src/lib/database-url.ts',
         'src/lib/effective-attributes.ts',
         'src/lib/helpful-votes.ts',
         'src/lib/home-discounts.ts',
         'src/lib/home-shortcut-settings.ts',
         'src/lib/home-shortcuts.ts',
         'src/lib/install-guard.ts',
         'src/lib/mail-settings.ts',
         'src/lib/mail.ts',
         'src/lib/media-assets.ts',
         'src/lib/money.ts',
         'src/lib/motion.ts',
         'src/lib/order-status.ts',
         'src/lib/payments/order-lifecycle.ts',
         'src/lib/payments/paid-notification.ts',
         'src/lib/price.ts',
         'src/lib/prisma.ts',
         'src/lib/product-catalog-sync.ts',
         'src/lib/product-category-assignment.ts',
         'src/lib/product-details.ts',
         'src/lib/product-lifecycle.ts',
         'src/lib/product-wizard.ts',
         'src/lib/providers/email.ts',
         'src/lib/providers/fake-payment.ts',
         'src/lib/providers/tabapay-adapter.ts',
         'src/lib/ratings.ts',
         'src/lib/require-admin.ts',
         'src/lib/require-permission.ts',
         'src/lib/sales.ts',
         'src/lib/session-errors.ts',
         'src/lib/slugify.ts',
         'src/lib/sms.ts',
         'src/lib/storefront-content.ts',
         'src/lib/unsubscribe.ts',
         'src/lib/user-guard.ts',
         'src/lib/validators.ts',
         'src/lib/variants.ts',
         'src/lib/video-media.ts',
      ],
      rules: {
         'hardcodes/no-runtime-text': 'error',
         '@typescript-eslint/no-magic-numbers': ['error', magicNumbersPolicy],
      },
   },

   /* ---------------- @shadcn/lint: design system ---------------- */
   /* All six rules at "error". The design system is enforced, not advisory:
      the palette is fully tokenised, off-scale values are gone, primitives own
      their own variants, and every class name is one Tailwind actually emits. */
   {
      files: TS_FILES,
      plugins: { shadcn },
      rules: {
         'shadcn/no-restyle': [
            'error',
            {
               allow: ['layout', 'spacing'],
               // Legacy screens preserve their existing classes while raw
               // controls migrate behind these typed primitive boundaries.
               // Palette/unknown-class checks still apply to their classNames.
               contracts: [
                  {
                     pattern:
                        '^(ControlInput|SelectField|ControlTextarea|ButtonBase)$',
                     allow: [
                        'layout',
                        'spacing',
                        'color',
                        'typography',
                        'shape',
                        'effects',
                        'motion',
                     ],
                  },
               ],
            },
         ],
         'shadcn/no-raw-colors': 'error',
         'shadcn/no-inline-styles': 'error',
         'shadcn/no-unknown-classes': 'error',
         'shadcn/require-static-classes': 'error',
         // The only arbitrary values left are intrinsically relational geometry
         // (viewport units, percentages, calc(), `inherit`). Nothing else may
         // leave the token scale.
         'shadcn/no-arbitrary-values': [
            'error',
            {
               allow: [
                  '*-[*vh]',
                  '*-[*vw]',
                  'h-[calc(*)]',
                  'top-[calc(*)]',
                  'bottom-[calc(*)]',
                  'pb-[env(*)]',
                  'pb-[calc(*)]',
                  'top-[*%]',
                  'rounded-[inherit]',
                  'lg:grid-cols-[.75fr_1fr]',
                  'md:grid-cols-[auto_1fr]',
               ],
            },
         ],
      },
   },

   /* Emails are the one place the design system genuinely cannot reach:
      react-email renders them through its own <Tailwind> runtime, which knows
      the stock palette but nothing about this project's @theme tokens — a
      class like `text-muted-foreground` would emit `hsl(var(--muted-…))` into
      an email client that has no stylesheet to resolve it against. So raw
      palette values and literal sizes are correct here.
      Every other shadcn rule still applies to these files. */
   {
      files: ['src/emails/**/*.tsx'],
      rules: {
         'shadcn/no-inline-styles': 'off',
         'shadcn/no-raw-colors': 'off',
         'shadcn/no-arbitrary-values': 'off',
      },
   },

   /* eslint-config-next ships these at "warn". Nothing may sit at warn, so they
      are raised to "error" like everything else. */
   {
      rules: {
         '@next/next/google-font-display': 'error',
         '@next/next/google-font-preconnect': 'error',
         '@next/next/next-script-for-ga': 'error',
         '@next/next/no-async-client-component': 'error',
         '@next/next/no-before-interactive-script-outside-document': 'error',
         '@next/next/no-css-tags': 'error',
         '@next/next/no-head-element': 'error',
         '@next/next/no-img-element': 'error',
         '@next/next/no-location-assign-relative-destination': 'error',
         '@next/next/no-page-custom-font': 'error',
         '@next/next/no-styled-jsx-in-document': 'error',
         '@next/next/no-title-in-document-head': 'error',
         '@next/next/no-typos': 'error',
         '@next/next/no-unwanted-polyfillio': 'error',
         'import/no-anonymous-default-export': 'error',
         'jsx-a11y/alt-text': 'error',
         'jsx-a11y/aria-props': 'error',
         'jsx-a11y/aria-proptypes': 'error',
         'jsx-a11y/aria-unsupported-elements': 'error',
         'jsx-a11y/role-has-required-aria-props': 'error',
         'jsx-a11y/role-supports-aria-props': 'error',
         'react-hooks/exhaustive-deps': 'error',
         'react-hooks/incompatible-library': 'error',
         'react-hooks/unsupported-syntax': 'error',
      },
   },

   /* eslint-config-next switches these off for the Next profile. They are worth
      having: one is an XSS guard, one catches misspelled attributes. The two
      left off are obsolete rather than inconvenient — `react-in-jsx-scope` was
      replaced by the automatic runtime in React 17, and `prop-types` is what
      TypeScript already does here. */
   {
      rules: {
         'react/jsx-no-target-blank': 'error',
         // cmdk's documented styling hook, used by `[&_[cmdk-input-wrapper]_svg]`.
         'react/no-unknown-property': [
            'error',
            { ignore: ['cmdk-input-wrapper'] },
         ],
         'react/no-unsafe': 'error',
      },
   },

   /* App Router only — there is no `pages/` directory for this rule to inspect,
      so it can only ever print a "Pages directory cannot be found" notice. */
   {
      rules: {
         '@next/next/no-html-link-for-pages': 'off',
      },
   },

   /* ---------------- React 19 hook rules ---------------- */
   /* Nothing here is advisory. The three rules that React 19 introduced were
      fixed rather than muted:
        - `static-components`: inline helper components became render helpers
        - `purity`: the Math.random() skeleton keys that broke hydration are gone
        - `set-state-in-effect`: the mounted-guard idiom is now
          useSyncExternalStore, prop->state syncs go through useSyncedState, and
          the user/cart contexts derive loading and cart during render instead of
          writing them from an effect. */
   {
      rules: {
         'react-hooks/static-components': 'error',
         'react-hooks/purity': 'error',
         'react-hooks/set-state-in-effect': 'error',
      },
   },

   /* ================= typescript-eslint: strict, type-aware ================= */
   /* https://typescript-eslint.io/users/configs/ — `strictTypeChecked` is the
      strictest shipped preset (it is a superset of recommended > strict), and
      `stylisticTypeChecked` adds the opinionated-but-consistent half. Both need
      real type information, hence `projectService` below. */
   ...tseslint.configs.strictTypeChecked.map((c) => ({
      ...c,
      files: TS_FILES,
   })),
   ...tseslint.configs.stylisticTypeChecked.map((c) => ({
      ...c,
      files: TS_FILES,
   })),
   ...typed,

   /* The `no-unsafe-*` family and the nullability rules are switched off on
      purpose, with the reason attached to each one, because this project does
      not run TypeScript in strict mode (`tsconfig.json` has
      `strict: false`): a rule that needs `strictNullChecks` to see `null` in a
      type cannot work without it, and `any` arrives from Prisma's generated
      payload types and from third-party `.d.ts` files, not from our code. */
   {
      files: TS_FILES,
      rules: {
         '@typescript-eslint/no-unsafe-assignment': 'off',
         '@typescript-eslint/no-unsafe-member-access': 'off',
         '@typescript-eslint/no-unsafe-call': 'off',
         '@typescript-eslint/no-unsafe-return': 'off',
         '@typescript-eslint/no-unsafe-argument': 'off',
         '@typescript-eslint/no-unnecessary-condition': 'off',
         '@typescript-eslint/no-useless-default-assignment': 'off',
         '@typescript-eslint/prefer-nullish-coalescing': 'off',
         '@typescript-eslint/no-unnecessary-boolean-literal-compare': 'off',
         // A number in a template literal is always rendered unambiguously
         // (`${percent}%`, `${page}`); the rule's default of "strings only"
         // would force pointless `String()` noise on arithmetic.
         '@typescript-eslint/restrict-template-expressions': [
            'error',
            { allowNumber: true },
         ],
         // `_`-prefixed names are the project's "intentionally unused" marker.
         '@typescript-eslint/no-unused-vars': [
            'error',
            {
               args: 'after-used',
               argsIgnorePattern: '^_',
               varsIgnorePattern: '^_',
               caughtErrors: 'all',
               caughtErrorsIgnorePattern: '^_',
               destructuredArrayIgnorePattern: '^_',
               ignoreRestSiblings: true,
            },
         ],
      },
   },

   /* ================= unicorn ================= */
   {
      files: TS_FILES,
      plugins: { unicorn },
      rules: {
         ...unicorn.configs.recommended.rules,
         // Abbreviation policing flags ~470 legitimate names (`img`, `id`, `db`,
         // `e`, `props`…). It is the one unicorn rule that is pure taste.
         'unicorn/prevent-abbreviations': 'off',
         // React components are PascalCase files, Next.js routes are lowercase
         // directories; a single case convention cannot hold both.
         'unicorn/filename-case': 'off',
         // `null` is meaningful here: it is what Prisma, `useRef`, the DOM and
         // the API contracts (JSON) return. Rewriting those to `undefined`
         // would change serialised payloads.
         'unicorn/no-null': 'off',
      },
   },

   /* ================= sonarjs ================= */
   {
      files: TS_FILES,
      plugins: { sonarjs },
      rules: {
         ...sonarjs.configs.recommended.rules,
      },
   },

   /* ================= eslint-comments ================= */
   /* Guards the suppressions themselves: a disable comment must name its rule
      and must be paired. The project has no suppressions left, and this keeps
      it that way. */
   {
      files: TS_FILES,
      plugins: { '@eslint-community/eslint-comments': eslintComments },
      rules: {
         ...eslintComments.configs.recommended.rules,
         '@eslint-community/eslint-comments/require-description': [
            'error',
            { ignore: [] },
         ],
      },
   },

   /* ================= import-x ================= */
   {
      files: TS_FILES,
      plugins: { 'import-x': importX },
      settings: {
         'import-x/resolver': { typescript: true, node: true },
      },
      rules: {
         'import-x/no-cycle': 'error',
         'import-x/no-self-import': 'error',
         'import-x/no-duplicates': 'error',
         'import-x/no-useless-path-segments': 'error',
         'import-x/no-absolute-path': 'error',
         'import-x/no-mutable-exports': 'error',
         'import-x/no-empty-named-blocks': 'error',
         'import-x/no-default-export': 'off',
         'import-x/order': 'off',
      },
   },

   /* ================= jsx-a11y: strict ================= */
   /* The `strict` preset adds ~15 more accessibility rules on top of the
      recommended set that eslint-config-next already ships. */
   {
      files: ['**/*.tsx'],
      rules: {
         ...jsxA11y.flatConfigs.strict.rules,
         'jsx-a11y/label-has-associated-control': [
            'error',
            {
               assert: 'either',
               controlComponents: [
                  'ControlInput',
                  'SelectField',
                  'ControlTextarea',
               ],
            },
         ],
      },
   },

   /* ================= secret + security guards ================= */
   {
      files: TS_FILES,
      plugins: { 'no-secrets': noSecrets, security },
      rules: {
         'no-secrets/no-secrets': ['error', { tolerance: 4.4 }],
         // eslint-plugin-security ships its 15 rules as "warn"; warnings are not
         // tolerated here, so the whole preset is promoted to "error".
         ...Object.fromEntries(
            Object.keys(security.configs.recommended.rules).map((rule) => [
               rule,
               'error',
            ])
         ),
         // Fires on every `obj[key]` (~21 hits) — the rule cannot tell a map
         // lookup from a prototype-pollution sink, so it reports both. The real
         // injection surface here is Prisma, which is parameterised.
         'security/detect-object-injection': 'off',
      },
   },
   /* `scripts/*.ts` run through `tsx`, which compiles them to CJS because this
      project is not `"type": "module"`. Top-level `await` is therefore a
      TransformError, so the one form this rule insists on is the one form that
      cannot run. The IIFE in `run-migrate-product-metadata.ts` is the
      workaround, and the rule flags that too. */
   {
      files: ['scripts/**/*.ts'],
      rules: {
         'unicorn/prefer-top-level-await': 'off',
      },
   },
]

export default config
