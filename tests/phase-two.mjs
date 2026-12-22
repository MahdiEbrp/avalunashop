/** Local-only acceptance against a disposable DB and development server. Never production. */
import assert from 'node:assert/strict'
import pg from 'pg'
const databaseUrl = process.env.DATABASE_URL
const base = process.env.PHASE_TWO_BASE ?? 'http://127.0.0.1:3200'
assert.equal(process.env.TEST_DISPOSABLE_DB, '1')
assert.ok(databaseUrl && new URL(databaseUrl).hostname === '127.0.0.1' && new URL(databaseUrl).pathname === '/phase2_test')
assert.ok(['127.0.0.1', 'localhost'].includes(new URL(base).hostname))
const db = new pg.Client({ connectionString: databaseUrl })
await db.connect()
const prefix = `phase2-${Date.now()}`
const checks = []
function pass(name) { checks.push(name); console.log(`PASS ${name}`) }
async function request(path, body, cookie) {
   const response = await fetch(`${base}${path}`, { method: body ? 'POST' : 'GET', headers: { origin: base, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) })
   const text = await response.text()
   return { status: response.status, text, response, data: (() => { try { return JSON.parse(text) } catch { return null } })() }
}
try {
   await db.query(`UPDATE "StoreSetting" SET "loginEnabled"=true,"signupEnabled"=true,"emailLoginEnabled"=true,"phoneLoginEnabled"=true WHERE id='default'`)
   const modes = await db.query(`SELECT mode FROM "MailSetting" UNION ALL SELECT mode FROM "SmsSetting"`)
   assert.equal(modes.rows.length, 2); assert.ok(modes.rows.every((row) => row.mode === 'Fake'))
   await db.query(`INSERT INTO "Brand" (id,title) VALUES ($1,$1);`, [prefix])
   await db.query(`INSERT INTO "Product" (id,title,images,keywords,price,stock,"isAvailable","brandId","updatedAt") VALUES ($1,$1,'{}','{}',1000,20,true,$2,now())`, [`${prefix}-product`, prefix])
   for (const [method, identifier] of [['email', `${prefix}@example.test`], ['phone', `09${Date.now().toString().slice(-9)}`]]) {
      const attempt = await request(`/api/auth/otp/${method}/try`, { [method]: identifier })
      assert.equal(attempt.status, 200, attempt.text)
      const captured = await db.query(`SELECT body FROM "CapturedMessage" WHERE recipient=$1 ORDER BY "createdAt" DESC LIMIT 1`, [identifier])
      const code = method === 'phone' ? captured.rows[0]?.body.match(/Code: (\d{6})/)?.[1] : captured.rows[0]?.body.match(/(?<!\d)\d{6}(?!\d)/)?.[0]
      assert.ok(code, 'fake channel must capture an actual OTP')
      const user = (await db.query(`SELECT id FROM "User" WHERE "${method}"=$1`, [identifier])).rows[0]
      await db.query(`INSERT INTO "Cart" ("userId") VALUES ($1) ON CONFLICT DO NOTHING`, [user.id])
      await db.query(`INSERT INTO "CartItem" (id,"cartId","productId",count) VALUES ($1,$2,$3,2)`, [`${prefix}-${method}`, user.id, `${prefix}-product`])
      const verify = await request(`/api/auth/otp/${method}/verify`, { [method]: identifier, OTP: code, cart: { items: [{ productId: `${prefix}-product`, count: 3 }, { productId: 'forged', count: 99 }] } })
      assert.equal(verify.status, 200, verify.text)
      const cookie = verify.response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ')
      assert.ok(cookie.includes('token='))
      const cart = await request('/api/cart', undefined, cookie)
      assert.equal(cart.status, 200, cart.text)
      const lines = await db.query(`SELECT "productId",count FROM "CartItem" WHERE "cartId"=$1`, [user.id])
      assert.deepEqual(lines.rows, [{ productId: `${prefix}-product`, count: 5 }])
      pass(`${method}: captured fake OTP → real session → authenticated cart, merged 2+3; forged product excluded`)
      if (method === 'email') {
         const address = await request('/api/addresses', { city: 'تهران', cityId: 'amar-c-2301021576', provinceId: 'amar-p-23', address: 'خیابان آزمایشی قدیمی', phone: '09123456789', postalCode: '1234567890' }, cookie)
         assert.equal(address.status, 200, address.text)
         const invalid = await request('/api/addresses', { city: 'تهران', provinceId: 'forged', address: 'خیابان آزمایشی', phone: '09123456789', postalCode: '1234567890' }, cookie)
         assert.equal(invalid.status, 400)
         const order = await request('/api/orders', { addressId: address.data.id, idempotencyKey: crypto.randomUUID() }, cookie)
         assert.equal(order.status, 201, order.text)
         const snapshot = (await db.query(`SELECT "shippingAddressSnapshot" FROM "Order" WHERE id=$1`, [order.data.id])).rows[0].shippingAddressSnapshot
         await db.query(`UPDATE "Address" SET address='نشانی جدید' WHERE id=$1`, [address.data.id])
         const after = (await db.query(`SELECT "shippingAddressSnapshot" FROM "Order" WHERE id=$1`, [order.data.id])).rows[0].shippingAddressSnapshot
         assert.deepEqual(after, snapshot); assert.equal(after.address, 'خیابان آزمایشی قدیمی')
         pass('address validation and immutable order snapshot after address mutation')
      }
   }
   await db.query(`UPDATE "StoreSetting" SET "signupEnabled"=false WHERE id='default'`)
   assert.equal((await request('/api/auth/otp/email/try', { email: `${prefix}-blocked@example.test` })).status, 403)
   const count = await db.query(`SELECT count(*)::int AS n FROM "User" WHERE email=$1`, [`${prefix}-blocked@example.test`])
   assert.equal(count.rows[0].n, 0)
   pass('disabled signup rejects API without creating an unverified row')
   await db.query(`UPDATE "StoreSetting" SET "loginEnabled"=false WHERE id='default'`)
   assert.equal((await request('/api/auth/otp/email/try', { email: `${prefix}@example.test` })).status, 403)
   assert.equal((await request('/api/auth/otp/email/verify', { email: `${prefix}@example.test`, OTP: '000000' })).status, 403)
   pass('closed login rejects both issuance and verification APIs for existing customer')
   console.log(JSON.stringify({ status: 'passed', checks }, null, 2))
} finally {
   await db.query(`UPDATE "StoreSetting" SET "loginEnabled"=true,"signupEnabled"=true,"emailLoginEnabled"=true,"phoneLoginEnabled"=true WHERE id='default'`)
   await db.end()
}
