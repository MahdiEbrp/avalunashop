/** Local-only PostgreSQL READ COMMITTED regression. SQL mirrors reserveCoupon;
 * the route unit test separately pins reservation-before-count call ordering.
 * Run: COUPON_TEST_DATABASE_URL=postgresql://...@127.0.0.1:55432/postgres node scripts/local-db/check-coupon-concurrency.mjs
 * Never uses DATABASE_URL. Creates and drops only a uniquely named test schema.
 */
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'

const url = new URL(process.env.COUPON_TEST_DATABASE_URL ?? '')
assert(
   ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname),
   'Local database required'
)
const schema = `coupon_test_${randomUUID().replaceAll('-', '')}`
const clients = Array.from(
   { length: 3 },
   () => new pg.Client({ connectionString: url.href })
)
const [admin, a, b] = clients
const reserve = (client) =>
   client.query(
      'UPDATE coupons SET stock = stock - 1 WHERE id = 1 AND stock >= 1 RETURNING id'
   )
const count = async (client) =>
   Number(
      (
         await client.query(
            "SELECT count(*) FROM orders WHERE user_id = 'buyer' AND coupon_id = 1 AND status = 'PendingPayment'"
         )
      ).rows[0].count
   )
const insert = (client) =>
   client.query("INSERT INTO orders VALUES ('buyer', 1, 'PendingPayment')")
const reset = () => admin.query('TRUNCATE orders; UPDATE coupons SET stock = 3')
try {
   await Promise.all(clients.map((client) => client.connect()))
   await admin.query(`CREATE SCHEMA "${schema}"`)
   for (const client of clients)
      await client.query(`SET search_path TO "${schema}"`)
   await admin.query(
      'CREATE TABLE coupons (id integer PRIMARY KEY, stock integer NOT NULL); INSERT INTO coupons VALUES (1,3); CREATE TABLE orders (user_id text, coupon_id integer, status text)'
   )

   // Old ordering: both transactions pass a cap of one before either locks.
   await Promise.all([
      a.query('BEGIN ISOLATION LEVEL READ COMMITTED'),
      b.query('BEGIN ISOLATION LEVEL READ COMMITTED'),
   ])
   assert.deepEqual(await Promise.all([count(a), count(b)]), [0, 0])
   await reserve(a)
   await insert(a)
   await a.query('COMMIT')
   await reserve(b)
   await insert(b)
   await b.query('COMMIT')
   assert.equal(await count(admin), 2)
   console.log('REPRODUCED: count-before-lock permits 2 uses with cap=1')

   // Fixed ordering: two open transactions contend for the same coupon row.
   for (let iteration = 0; iteration < 10; iteration++) {
      await reset()
      await Promise.all([
         a.query('BEGIN ISOLATION LEVEL READ COMMITTED'),
         b.query('BEGIN ISOLATION LEVEL READ COMMITTED'),
      ])
      assert.equal((await reserve(a)).rowCount, 1)
      const waitingReservation = reserve(b)
      assert.equal(await count(a), 0)
      await insert(a)
      await a.query('COMMIT')
      assert.equal((await waitingReservation).rowCount, 1)
      assert.equal(await count(b), 1) // cap reached; checkout throws and rolls back
      await b.query('ROLLBACK')
      assert.equal(await count(admin), 1)
      assert.equal(
         (await admin.query('SELECT stock FROM coupons')).rows[0].stock,
         2
      )
   }
   console.log(
      'PASS: 10 contended transactions keep uses=1 and stock=2 after loser rollback'
   )
} finally {
   await Promise.allSettled([a.query('ROLLBACK'), b.query('ROLLBACK')])
   await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
   await Promise.allSettled(clients.map((client) => client.end()))
}
