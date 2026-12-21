/**
 * Browser QA against the built Next app and CI's disposable PostgreSQL.
 * Only the provider availability probe is fulfilled locally: CI has no Blob
 * credentials, and the browser must never contact a real storage provider.
 * Asset lists, detail requests, permissions, and writes use the real server.
 */
import chromiumBinary from '@sparticuz/chromium'
import axe from 'axe-core'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'

import { BASE, DATABASE_URL, check, dbQuery, section } from './harness.mjs'

const WIDTHS = [320, 375, 768, 1024, 1440]
const FIXTURE_LISTS = new Set([
   '/admin/attributes',
   '/admin/blogs',
   '/admin/tickets',
])
// Every top-level admin destination, not only the media page. The list mirrors
// ADMIN_NAV_ROUTES; a missing/new route must be reviewed with this browser pass.
const PAGES = [
   '/admin',
   '/admin/orders',
   '/admin/tickets',
   '/admin/contact-inquiries',
   '/admin/payments',
   '/admin/products',
   '/admin/categories',
   '/admin/brands',
   '/admin/attributes',
   '/admin/codes',
   '/admin/banners',
   '/admin/blogs',
   '/admin/users',
   '/admin/shipping',
   '/admin/tax',
   '/admin/gateways',
   '/admin/notifications',
   '/admin/settings',
   '/admin/media', // last: details and accessibility assertions continue here
]

async function offscreenControls(page) {
   return page.locator('button, [role="button"], a').evaluateAll((nodes) =>
      nodes.flatMap((node) => {
         const element = node
         const rect = element.getBoundingClientRect()
         const style = getComputedStyle(element)
         if (
            style.display === 'none' ||
            style.visibility === 'hidden' ||
            rect.width === 0 ||
            rect.height === 0 ||
            rect.bottom < 0 ||
            rect.top > innerHeight ||
            element.closest('[aria-hidden="true"], [inert]')
         )
            return []
         if (rect.left >= -2 && rect.right <= innerWidth + 2) return []
         // Desktop tables intentionally scroll horizontally. A control in an
         // explicit scroll area is reachable by scrolling that area; a card
         // with an action beyond the viewport is not.
         let parent = element.parentElement
         while (parent && parent !== document.body) {
            if (
               parent.scrollWidth > parent.clientWidth + 2 &&
               /^(auto|scroll)$/.test(getComputedStyle(parent).overflowX)
            )
               return []
            parent = parent.parentElement
         }
         return [
            `${(element.getAttribute('aria-label') || element.textContent || element.tagName).trim().slice(0, 55)} (${Math.round(rect.left)}..${Math.round(rect.right)})`,
         ]
      })
   )
}

// The row action column is at the left edge of RTL tables. Horizontal
// overflow is intentional, but the action itself must remain clickable at
// the initial scroll position (without dragging the table first).
const ACTION_LISTS = new Set([
   '/admin/banners',
   '/admin/brands',
   '/admin/categories',
   '/admin/codes',
   '/admin/orders',
   '/admin/payments',
   '/admin/users',
   // The three T3 lists have both a desktop table and mobile cards.
   ...FIXTURE_LISTS,
])
const MOBILE_CARD_LISTS = new Set([
   '/admin/attributes',
   '/admin/blogs',
   '/admin/tickets',
])

async function waitForFixtureRow(page, path, width) {
   if (!FIXTURE_LISTS.has(path)) return
   // The heading arrives before streamed server rows/hydrated client tables.
   // Waiting for a real fixture row prevents a fast navigation from turning
   // an unrendered list into a misleading "empty" acceptance result.
   const row =
      width < 768
         ? page.locator('main ul[class~="md:hidden"] > li').first()
         : page.locator('main table tbody tr').first()
   await row.waitFor({ state: 'visible', timeout: 15_000 })
}

async function checkListRowActions(page, path, width, theme = 'light') {
   if (width >= 768 && ACTION_LISTS.has(path)) {
      const actions = page.locator('main table tbody tr td:last-child')
      const count = await actions.count()
      // Empty lists have no row action to test; record that explicitly rather
      // than pretending a viewport assertion was exercised.
      if (count === 0) {
         if (FIXTURE_LISTS.has(path)) {
            check(
               `browser ${width}px ${path} ${theme}: fixture renders desktop rows`,
               false
            )
         } else {
            console.log(
               `  browser ${width}px ${path} ${theme}: no row actions to probe`
            )
         }
         return
      }
      // Measure *before* Playwright can auto-scroll the container into view.
      const rects = await actions.evaluateAll((cells) =>
         cells.map((cell) => {
            const box = cell.getBoundingClientRect()
            return { left: box.left, right: box.right }
         })
      )
      check(
         `browser ${width}px ${path} ${theme}: all ${count} RTL action cells visible without scrolling`,
         rects.every((rect) => rect.left >= -2 && rect.right <= width + 2),
         rects
            .map(
               (rect) => `${Math.round(rect.left)}..${Math.round(rect.right)}`
            )
            .join(', ')
      )
      for (let i = 0; i < count; i++) {
         const control = actions.nth(i).locator('button, a').first()
         if (await control.count()) {
            // Trial checks hit-testing but does not activate destructive controls.
            await control.click({ trial: true, timeout: 5_000 })
         }
      }
      check(
         `browser ${width}px ${path} ${theme}: all row actions accept clicks`,
         true
      )
   }
   if (width < 768 && MOBILE_CARD_LISTS.has(path)) {
      const cards = page.locator('main ul[class~="md:hidden"] > li')
      if (!(await cards.count())) {
         check(
            `browser ${width}px ${path} ${theme}: fixture renders mobile cards`,
            false
         )
         return
      }
      check(
         `browser ${width}px ${path} ${theme}: mobile cards replace the desktop table`,
         !(await page.locator('main table').first().isVisible()) &&
            (await cards.first().isVisible())
      )
      const actions = cards.locator('a, button')
      const rects = await actions.evaluateAll((elements) =>
         elements.map((element) => {
            const box = element.getBoundingClientRect()
            return { left: box.left, right: box.right }
         })
      )
      check(
         `browser ${width}px ${path} ${theme}: all mobile card controls inside viewport`,
         rects.length > 0 &&
            rects.every((rect) => rect.left >= -2 && rect.right <= width + 2),
         rects
            .map(
               (rect) => `${Math.round(rect.left)}..${Math.round(rect.right)}`
            )
            .join(', ')
      )
      for (let i = 0; i < (await actions.count()); i++) {
         await actions.nth(i).click({ trial: true, timeout: 5_000 })
      }
      check(
         `browser ${width}px ${path} ${theme}: all mobile card controls accept clicks`,
         true
      )
   }
}

export async function checkAdminBrowserAcceptance({ ownerCookie, customerId }) {
   if (
      process.env.TEST_DISPOSABLE_DB !== '1' ||
      !['127.0.0.1', 'localhost'].includes(new URL(DATABASE_URL).hostname) ||
      !customerId
   ) {
      throw new Error(
         'Browser acceptance requires a disposable loopback PostgreSQL database and customer fixture'
      )
   }
   section('Real Chromium admin browser — responsive controls and media')
   const id = `e2e-browser-${randomUUID()}`
   const fixtureId = randomUUID()
   const slug = `e2e-ui-${fixtureId}`
   const url = `https://store1.public.blob.vercel-storage.com/avalunashop/${id}.png`
   const cookie = ownerCookie.split(';')[0]
   const [name, value] = cookie.split('=')
   if (!name || !value) throw new Error('Missing admin browser session')
   await dbQuery(
      `INSERT INTO "MediaAsset" (id, provider, url, pathname, name, mime, bytes, "createdAt", "updatedAt")
       VALUES ($1, 'Blob', $2, $3, $4, 'image/png', 1024, NOW(), NOW())`,
      [id, url, `avalunashop/${id}.png`, `${id}.png`]
   )
   let browser
   try {
      // T3 needs real rows: an empty list cannot prove that the row action is
      // visible, hit-testable, or replaced by a mobile card. This database is
      // disposable; the fixtures are removed even if a browser assertion fails.
      await dbQuery(
         `INSERT INTO "AttributeDefinition" (id, name, key, type, "createdAt", "updatedAt")
          VALUES ($1, $2, $3, 'TEXT', NOW(), NOW())`,
         [fixtureId, `UI fixture ${fixtureId}`, slug]
      )
      await dbQuery(
         `INSERT INTO "Author" (id, email, name, "createdAt", "updatedAt")
          VALUES ($1, $2, $3, NOW(), NOW())`,
         [fixtureId, `${slug}@example.test`, 'Browser fixture']
      )
      await dbQuery(
         `INSERT INTO "Blog" (slug, title, image, description, categories, keywords, "authorId", "createdAt", "updatedAt")
          VALUES ($1, $2, '/dev/fixture.png', 'Browser layout fixture', ARRAY[]::text[], ARRAY[]::text[], $3, NOW(), NOW())`,
         [slug, `UI fixture ${fixtureId}`, fixtureId]
      )
      await dbQuery(
         `INSERT INTO "Ticket" (id, subject, "customerId", "createdAt", "updatedAt", "lastMessageAt")
          VALUES ($1, $2, $3, NOW(), NOW(), NOW())`,
         [fixtureId, `UI fixture ${fixtureId}`, customerId]
      )
      browser = await chromium.launch({
         executablePath: await chromiumBinary.executablePath(),
         args: chromiumBinary.args,
         headless: true,
      })
      for (const width of WIDTHS) {
         const context = await browser.newContext({
            viewport: { width, height: 850 },
            locale: 'fa-IR',
         })
         try {
            await context.addCookies([
               { name, value, url: BASE, httpOnly: true, sameSite: 'Lax' },
               { name: 'admin-logged-in', value: 'true', url: BASE },
            ])
            const page = await context.newPage()
            // The fixture URL resembles a Blob URL, but must not make even a
            // read request to somebody's external storage from CI.
            await page.route('**/*', async (route) => {
               if (new URL(route.request().url()).origin !== BASE) {
                  await route.abort()
               } else await route.continue()
            })
            await page.route('**/api/admin/media', async (route) => {
               if (route.request().method() === 'GET') {
                  await route.fulfill({ json: { sources: ['blob'] } })
               } else await route.continue()
            })
            await page.goto(`${BASE}/admin`, { waitUntil: 'domcontentloaded' })
            if (width < 1024) {
               await page.getByRole('button', { name: 'باز کردن منو' }).click()
               await page
                  .getByRole('dialog', { name: 'بخش‌های پنل مدیریت' })
                  .getByRole('link', { name: 'رسانه‌ها' })
                  .click()
            } else {
               await page
                  .getByRole('link', { name: 'رسانه‌ها' })
                  .first()
                  .click()
            }
            await page.waitForURL('**/admin/media')
            check(
               `browser ${width}px: media opens from admin navigation`,
               new URL(page.url()).pathname === '/admin/media'
            )
            for (const path of PAGES) {
               const response = await page.goto(`${BASE}${path}`, {
                  waitUntil: 'domcontentloaded',
               })
               await page.locator('h1').first().waitFor({ timeout: 15_000 })
               if (path === '/admin/media') {
                  await page
                     .getByRole('button', { name: `جزئیات ${id}.png` })
                     .first()
                     .waitFor({ timeout: 15_000 })
               }
               await waitForFixtureRow(page, path, width)
               await checkListRowActions(page, path, width)
               const clipped = await offscreenControls(page)
               const documentWidth = await page.evaluate(
                  () => document.documentElement.scrollWidth
               )
               check(
                  `browser ${width}px ${path}: authenticated and actions stay in viewport`,
                  response?.status() === 200 &&
                     clipped.length === 0 &&
                     documentWidth <= width + 2,
                  `${response?.status()} scroll=${documentWidth} ${clipped.slice(0, 3).join('; ')}`
               )
            }
            // Probe the populated T3 lists in the dark palette too. The
            // non-fixture lists can legitimately have zero rows in a fresh DB.
            if (width !== 375) {
               await page.evaluate(() => localStorage.setItem('theme', 'dark'))
               for (const path of FIXTURE_LISTS) {
                  const response = await page.goto(`${BASE}${path}`, {
                     waitUntil: 'domcontentloaded',
                  })
                  await page.locator('h1').first().waitFor({ timeout: 15_000 })
                  check(
                     `browser ${width}px ${path}: dark theme is active`,
                     response?.status() === 200 &&
                        (await page.locator('html.dark').count()) === 1
                  )
                  await waitForFixtureRow(page, path, width)
                  await checkListRowActions(page, path, width, 'dark')
               }
               // Accessibility and focus restoration below exercise media,
               // not whichever list the dark-theme pass visited last.
               await page.goto(`${BASE}/admin/media`, {
                  waitUntil: 'domcontentloaded',
               })
               await page
                  .getByRole('button', { name: `جزئیات ${id}.png` })
                  .first()
                  .waitFor({ timeout: 15_000 })
            }
            await page.addScriptTag({ content: axe.source })
            const accessibility = async () =>
               page.evaluate(async () => {
                  const result = await window.axe.run(document, {
                     runOnly: {
                        type: 'tag',
                        values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
                     },
                  })
                  return result.violations.map(
                     (item) => `${item.id}: ${item.nodes.length}`
                  )
               })
            const pageViolations = await accessibility()
            check(
               `browser ${width}px: media page WCAG A/AA automated scan`,
               pageViolations.length === 0,
               pageViolations.join('; ')
            )
            const openDetails = page
               .getByRole('button', { name: `جزئیات ${id}.png` })
               .first()
            await openDetails.focus()
            await page.keyboard.press('Enter')
            const dialog = page.getByRole('dialog', { name: 'جزئیات رسانه' })
            await dialog.waitFor()
            check(
               `browser ${width}px: media details dialog opens`,
               await dialog.isVisible()
            )
            const dialogViolations = await accessibility()
            check(
               `browser ${width}px: media dialog WCAG A/AA automated scan`,
               dialogViolations.length === 0,
               dialogViolations.join('; ')
            )
            await page.keyboard.press('Escape')
            await dialog.waitFor({ state: 'hidden' })
            // The portal can become hidden before Radix's close-auto-focus
            // callback finishes. Verify the eventual focus target, not the
            // intermediate frame (particularly on the mobile viewport).
            await page.waitForFunction(
               (button) => document.activeElement === button,
               await openDetails.elementHandle(),
               { timeout: 3000 }
            )
            check(
               `browser ${width}px: Escape closes details and restores focus`,
               !(await dialog.isVisible()) &&
                  (await openDetails.evaluate(
                     (button) => document.activeElement === button
                  ))
            )
         } finally {
            await context.close()
         }
      }
   } finally {
      await browser?.close()
      await dbQuery('DELETE FROM "Ticket" WHERE id = $1', [fixtureId])
      await dbQuery('DELETE FROM "Blog" WHERE slug = $1', [slug])
      await dbQuery('DELETE FROM "Author" WHERE id = $1', [fixtureId])
      await dbQuery('DELETE FROM "AttributeDefinition" WHERE id = $1', [
         fixtureId,
      ])
      await dbQuery('DELETE FROM "MediaAsset" WHERE id = $1', [id])
   }
}
