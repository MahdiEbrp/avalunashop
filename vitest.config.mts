import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

const stub = (name: string) =>
   fileURLToPath(new URL(`./tests/stubs/${name}.ts`, import.meta.url))

export default defineConfig({
   plugins: [react(), tsconfigPaths()],
   resolve: {
      alias: [
         {
            find: /^@\/(.*)$/,
            replacement: fileURLToPath(new URL('./src/$1', import.meta.url)),
         },
         {
            find: /^@\/generated\/prisma\/client$/,
            replacement: stub('prisma-client'),
         },
         {
            find: /^\.\.\/generated\/prisma\/client$/,
            replacement: stub('prisma-client'),
         },
         {
            find: /^@node-rs\/argon2$/,
            replacement: stub('node-rs-argon2'),
         },
         {
            find: /^next\/font\/google$/,
            replacement: stub('next-font-google'),
         },
         { find: /^next-intl\/server$/, replacement: stub('next-intl-server') },
         { find: /^next-intl$/, replacement: stub('next-intl') },
         { find: /^next-cloudinary$/, replacement: stub('next-cloudinary') },
         {
            find: /^@vercel\/blob\/client$/,
            replacement: stub('vercel-blob'),
         },
         { find: /^@vercel\/blob$/, replacement: stub('vercel-blob') },
      ],
   },
   test: {
      projects: [
         {
            extends: true,
            test: {
               name: 'server',
               environment: 'node',
               include: ['tests/unit/**/*.test.ts'],
               exclude: ['**/node_modules/**', 'tests/unit/scripts/**'],
            },
         },
         {
            extends: true,
            test: {
               /* PGlite boots a real PostgreSQL in beforeAll; on a loaded
                  machine that alone can exceed the default 10s hook
                  timeout and flake the whole file. */
               name: 'scripts',
               environment: 'node',
               include: ['tests/unit/scripts/**/*.test.ts'],
               testTimeout: 60_000,
               hookTimeout: 60_000,
            },
         },
         {
            extends: true,
            test: {
               name: 'client',
               environment: 'jsdom',
               include: ['tests/unit/**/*.test.tsx'],
            },
         },
      ],
      globals: true,
      setupFiles: ['./tests/setup.ts'],
      css: false,
      testTimeout: 20_000,
      coverage: {
         provider: 'v8',
         reporter: ['text', 'json-summary', 'html'],
         reportsDirectory: './coverage',
         include: ['src/**/*.{ts,tsx}'],
         exclude: ['src/generated/**', 'src/types/**'],
      },
   },
})
