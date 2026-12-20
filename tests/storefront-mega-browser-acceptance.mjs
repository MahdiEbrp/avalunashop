/** Browser QA for the real, built storefront against a disposable local DB.
 * No production host or remote media service is used. Screenshots are local
 * artifacts, not Git fixtures; compare the two themes at each desktop width. */
import chromiumBinary from '@sparticuz/chromium'
import { randomUUID } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

import { decompressBrotli } from '../scripts/local-db/brotli.mjs'
import { BASE, DATABASE_URL, check, dbQuery, req, section } from './harness.mjs'

const WIDTHS = [1024, 1280, 1440, 1920, 2560]
const SHOTS = 'artifacts/mega-menu'

export async function checkStorefrontMegaMenu({ ownerCookie, productId }) {
   if (
      process.env.TEST_DISPOSABLE_DB !== '1' ||
      !['127.0.0.1', 'localhost'].includes(new URL(DATABASE_URL).hostname)
   ) {
      throw new Error(
         'Mega menu QA requires a disposable loopback PostgreSQL database'
      )
   }
   section('Real Chromium storefront mega menu — geometry and themes')
   const suffix = randomUUID().slice(0, 8)
   const rows = [
      {
         id: `mega-root-${suffix}`,
         title: `آزمون مگامنو ${suffix}`,
         parentId: null,
      },
      {
         id: `mega-a-${suffix}`,
         title: 'زیردسته اصلی آزمون',
         parentId: `mega-root-${suffix}`,
      },
      {
         id: `mega-b-${suffix}`,
         title: 'زیردسته دوم آزمون',
         parentId: `mega-root-${suffix}`,
      },
      ...Array.from({ length: 10 }, (_, index) => ({
         id: `mega-${index}-${suffix}`,
         title: `زیردسته سوم ${index}`,
         parentId: `mega-a-${suffix}`,
      })),
      {
         id: `mega-deep-${suffix}`,
         title: 'سطح چهارم پنهان',
         parentId: `mega-0-${suffix}`,
      },
   ]
   const ids = rows.map(({ id }) => id)
   let browser
   try {
      for (const [index, row] of rows.entries()) {
         await dbQuery(
            'INSERT INTO "Category" (id, title, "parentId", "sortOrder", "createdAt", "updatedAt") VALUES ($1, $2, $3, $4, NOW(), NOW())',
            [row.id, row.title, row.parentId, index]
         )
      }
      // Each visible branch needs a published product in its subtree.
      for (const id of [rows[2].id, ...rows.slice(3).map((row) => row.id)]) {
         await dbQuery(
            'INSERT INTO "_CategoryToProduct" ("A", "B") VALUES ($1, $2)',
            [id, productId]
         )
      }
      const refresh = await req(`/api/admin/categories/${rows[0].id}`, {
         method: 'PATCH',
         cookie: ownerCookie,
         body: { sortOrder: 0 },
      })
      check(
         'browser mega fixture invalidates the category cache',
         refresh.status === 200,
         String(refresh.status)
      )
      await mkdir(SHOTS, { recursive: true })
      const libDir = await decompressBrotli(
         new URL(
            '../node_modules/@sparticuz/chromium/bin/al2023.tar.br',
            import.meta.url
         )
      )
      browser = await chromium.launch({
         executablePath: await chromiumBinary.executablePath(),
         args: chromiumBinary.args,
         env: {
            ...process.env,
            LD_LIBRARY_PATH: `${libDir}:${process.env.LD_LIBRARY_PATH ?? ''}`,
         },
         headless: true,
      })
      for (const width of WIDTHS) {
         for (const theme of ['light', 'dark']) {
            const context = await browser.newContext({
               viewport: { width, height: 900 },
               locale: 'fa-IR',
            })
            try {
               const page = await context.newPage()
               await page.route('**/*', async (route) => {
                  if (new URL(route.request().url()).origin !== BASE)
                     await route.abort()
                  else await route.continue()
               })
               const response = await page.goto(BASE, {
                  waitUntil: 'domcontentloaded',
               })
               const trigger = page.getByRole('button', {
                  name: 'دسته‌بندی کالاها',
               })
               await trigger.click()
               const panel = page.getByRole('region', {
                  name: 'دسته‌بندی کالاها',
               })
               await panel.waitFor()
               let root = panel
                  .getByRole('list', { name: 'دسته‌بندی‌ها' })
                  .getByRole('link', { name: new RegExp(suffix) })
               if (!(await root.count())) {
                  await panel.getByRole('button', { name: /بیشتر/ }).click()
                  root = panel
                     .getByRole('list', { name: 'دسته‌بندی‌ها' })
                     .getByRole('link', { name: new RegExp(suffix) })
               }
               await root.hover()
               await panel
                  .getByRole('link', { name: 'زیردسته اصلی آزمون' })
                  .waitFor()
               const grandchildren = await Promise.all(
                  rows
                     .slice(3, 13)
                     .map(({ id }) =>
                        panel
                           .locator(`a[href="/products?category=${id}"]`)
                           .count()
                     )
               )
               check(
                  `mega menu ${width}px ${theme}: seven grandchildren, view-all and no fourth level`,
                  grandchildren.slice(0, 7).every((count) => count === 1) &&
                     grandchildren.slice(7).every((count) => count === 0) &&
                     (await panel
                        .getByRole('link', { name: 'مشاهده همه' })
                        .count()) === 2 &&
                     (await panel
                        .getByRole('link', { name: 'سطح چهارم پنهان' })
                        .count()) === 0
               )
               await page.evaluate((mode) => {
                  document.documentElement.classList.toggle(
                     'dark',
                     mode === 'dark'
                  )
               }, theme)
               const geometry = await panel.evaluate((element) => {
                  const rect = element.getBoundingClientRect()
                  const titles = [...element.querySelectorAll('.line-clamp-2')]
                  return {
                     left: rect.left,
                     right: rect.right,
                     background: getComputedStyle(element).backgroundColor,
                     clamped:
                        titles.length > 0 &&
                        titles.every(
                           (title) =>
                              getComputedStyle(title).webkitLineClamp === '2'
                        ),
                  }
               })
               check(
                  `mega menu ${width}px ${theme}: loaded, within viewport and titles clamped`,
                  response?.status() === 200 &&
                     geometry.left >= -2 &&
                     geometry.right <= width + 2 &&
                     geometry.clamped &&
                     geometry.background !== 'rgba(0, 0, 0, 0)',
                  `${response?.status()} ${Math.round(geometry.left)}..${Math.round(geometry.right)} clamped=${geometry.clamped}`
               )
               await panel.screenshot({
                  path: `${SHOTS}/${width}-${theme}.png`,
                  animations: 'disabled',
               })
            } finally {
               await context.close()
            }
         }
      }
   } finally {
      await browser?.close()
      await dbQuery(
         'DELETE FROM "_CategoryToProduct" WHERE "A" = ANY($1::text[]) AND "B" = $2',
         [ids, productId]
      )
      for (const { id } of rows.toReversed()) {
         await dbQuery('DELETE FROM "Category" WHERE id = $1', [id])
      }
      // Do not leave a cached preview of removed test categories for later E2E steps.
      const [existing] = await dbQuery(
         'SELECT c.id, c."sortOrder" FROM "Category" c JOIN "_CategoryToProduct" cp ON cp."A" = c.id WHERE cp."B" = $1 LIMIT 1',
         [productId]
      )
      if (existing) {
         await req(`/api/admin/categories/${existing.id}`, {
            method: 'PATCH',
            cookie: ownerCookie,
            body: { sortOrder: existing.sortOrder },
         })
      }
   }
}
