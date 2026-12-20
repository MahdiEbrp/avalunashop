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

import { BASE, check, dbQuery, section } from './harness.mjs'

const WIDTHS = [320, 375, 768, 1024]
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

export async function checkAdminBrowserAcceptance({ ownerCookie }) {
   if (process.env.TEST_DISPOSABLE_DB !== '1') {
      throw new Error(
         'Browser acceptance requires a disposable PostgreSQL database'
      )
   }
   section('Real Chromium admin browser — responsive controls and media')
   const id = `e2e-browser-${randomUUID()}`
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
      await dbQuery('DELETE FROM "MediaAsset" WHERE id = $1', [id])
   }
}
