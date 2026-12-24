/** Destructive acceptance/benchmark. Only an explicitly disposable loopback DB. */
import assert from 'node:assert/strict'
import { rehearseCategoryRelease } from './phase-one-release.mjs'
import { previewSqlFromSource } from './phase-one-preview-sql.mjs'
import { spawn } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { DATABASE_URL, JWT_SECRET, OTP_PEPPER, PORT, dbQuery, mintToken, req, startServer, stopServer, closeDb } from './harness.mjs'

const target = new URL(DATABASE_URL)
assert.ok(process.env.TEST_DISPOSABLE_DB === '1' && ['127.0.0.1', 'localhost'].includes(target.hostname) && /phase1|test|avalunashop/.test(target.pathname), 'Set TEST_DISPOSABLE_DB=1 and a disposable loopback database')
const size = Number(process.env.PHASE_ONE_PRODUCTS ?? 10000)
assert.ok(Number.isInteger(size) && size >= 1000 && size <= 50000)
const prefix = `phase1-${Date.now()}`
const report = { status: 'running', products: size, categoryDepth: 3, checks: [], timingsMs: {} }
const passed = (name) => { report.checks.push(name); console.log(`PASS ${name}`) }
let replica
try {
   await rehearseCategoryRelease(DATABASE_URL)
   passed('real PostgreSQL release, duplicate preflight and rollback rehearsal')
   // Install fixtures are deliberately explicit, never used by production code.
   await dbQuery(`INSERT INTO "User" (id,email,"isCustomer","updatedAt") VALUES ($1,$2,false,now())`, [prefix, `${prefix}@example.test`])
   await dbQuery(`INSERT INTO "Role" (id,"labelKey",rank) VALUES ('owner','adminRoles.owner',100) ON CONFLICT DO NOTHING`)
   await dbQuery(`INSERT INTO "UserRole" ("userId","roleId") VALUES ($1,'owner')`, [prefix])
   await dbQuery(`INSERT INTO "InstallationState" (id,"completedAt","updatedAt") VALUES ('default',now(),now()) ON CONFLICT (id) DO UPDATE SET "completedAt"=now()`)
   await dbQuery(readFileSync('docs/release-sql/category-sibling-titles.sql', 'utf8'))
   const [index] = await dbQuery(`SELECT indisunique, indisvalid, indnullsnotdistinct FROM pg_index WHERE indexrelid='"Category_parentId_title_key"'::regclass`)
   assert.ok(index.indisunique && index.indisvalid && index.indnullsnotdistinct)
   passed('PostgreSQL index is valid, unique and NULLS NOT DISTINCT')
   await dbQuery(`INSERT INTO "Brand" (id,title) VALUES ($1,$2)`, [prefix, prefix])
   await dbQuery(`INSERT INTO "Category" (id,title,"parentId","updatedAt") VALUES ($1,$1,null,now()),($2,$2,$1,now()),($3,$3,$2,now())`, [prefix, `${prefix}-branch`, `${prefix}-leaf`])
   await dbQuery(`INSERT INTO "Product" (id,title,images,keywords,price,stock,"isAvailable","brandId","updatedAt") SELECT $1 || '-' || n, $1 || ' item ' || n, '{}','{}',100000,10,true,$1,now() FROM generate_series(1,$2::int) n`, [prefix, size])
   await dbQuery(`INSERT INTO "_CategoryToProduct" ("A","B") SELECT $1 || '-leaf', id FROM "Product" WHERE "brandId"=$1`, [prefix])
   const source = readFileSync('src/lib/category-preview-products.ts', 'utf8')
   const previewSql = previewSqlFromSource(source)
   const previewStarted = performance.now()
   const preview = await dbQuery(previewSql, [[`${prefix}-leaf`]])
   report.timingsMs.independentPreview = Math.round(performance.now() - previewStarted)
   assert.equal(preview.length, 4)
   passed('production LATERAL preview SQL returns four independently from a 10k-product leaf')
   const databaseSize = await dbQuery('SELECT count(*)::int AS n FROM "Product"')
   report.databaseProducts = databaseSize[0].n
   await startServer()
   const cookie = `admin-token=${await mintToken(prefix, 'admin')}`
   const initial = await req(`/api/admin/categories/${prefix}`, { method: 'PATCH', cookie, body: { title: prefix } })
   assert.equal(initial.status, 200, initial.text)
   const path = `/products?category=${prefix}&brand=${prefix}`
   const cold = await req(path)
   assert.equal(cold.status, 200)
   assert.ok(cold.text.includes(size.toLocaleString('fa-IR')))
   report.timingsMs.coldListing = Math.round(cold.ms)
   const warm = await req(path)
   assert.equal(warm.status, 200)
   report.timingsMs.warmListing = Math.round(warm.ms)
   assert.ok(cold.ms < 15000 && warm.ms < 10000, 'local 10k listing budget exceeded')
   passed('10k membership scan/count and warm listing stay within the local acceptance budget')
   if (process.env.NEXT_SHARED_CACHE_DIR) {
      replica = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORT + 1), '-H', '0.0.0.0'], { env: { ...process.env, NODE_ENV: 'production', JWT_SECRET_KEY: JWT_SECRET, OTP_PEPPER }, stdio: 'ignore' })
      let ready = false
      for (let i = 0; i < 60 && !ready; i++) {
         try { ready = (await fetch(`http://127.0.0.1:${PORT + 1}${path}`)).ok } catch {}
         if (!ready) await new Promise((resolve) => setTimeout(resolve, 500))
      }
      assert.ok(ready, 'second Next process failed to start')
   }
   const newTitle = `${prefix}-renamed`
   const renamed = await req(`/api/admin/categories/${prefix}`, { method: 'PATCH', cookie, body: { title: newTitle } })
   assert.equal(renamed.status, 200, renamed.text)
   const afterRename = await req(path)
   assert.ok(afterRename.text.includes(newTitle), 'category cache did not invalidate on the next HTTP request')
   passed('real admin category write invalidates the next storefront request')
   if (replica) {
      const second = await fetch(`http://127.0.0.1:${PORT + 1}${path}`)
      assert.ok((await second.text()).includes(newTitle), 'second process served a stale category after admin write')
      passed('independent second Next process observes catalog tag invalidation through shared cache')
   }
   const menu = await req('/api/admin/settings/category-menu', { method: 'PUT', cookie, body: [{ categoryId: prefix, showInMenu: false, sortOrder: 0 }] })
   assert.equal(menu.status, 200, menu.text)
   const home = await req('/')
   assert.equal(home.status, 200)
   passed('primary admin menu save and subsequent storefront render succeed')
   // Root and sibling rejection use HTTP too, not just an SQL mock.
   const duplicate = await req('/api/admin/categories', { method: 'POST', cookie, body: { title: newTitle } })
   assert.equal(duplicate.status, 409, duplicate.text)
   passed('duplicate root is rejected over the real admin API')
   report.status = 'passed'
} finally {
   if (report.status === 'running') report.status = 'failed'
   replica?.kill('SIGTERM')
   stopServer()
   await closeDb()
   mkdirSync('artifacts', { recursive: true })
   writeFileSync('artifacts/phase-one-acceptance.json', JSON.stringify(report, null, 2))
}
