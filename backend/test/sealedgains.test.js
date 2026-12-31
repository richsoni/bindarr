// What each sealed product has made (utils/sealedGains.js): paid, sold for and left,
// with sales taken back, units sold sealed, products unboxed from another and cards
// traded away.
const path = require('path');
const os = require('os');
const fs = require('fs');
const assert = require('assert');

const tmpDb = path.join(os.tmpdir(), `bindarr-sealed-gains-${process.pid}.db`);
process.env.DB_PATH = tmpDb;

const db = require('../src/db');
const { sealedGains, sealedSales } = require('../src/utils/sealedGains');

const insert = async (table, row) => (await db.run(
  `INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`, Object.values(row)
)).lastID;

async function main() {
  await db.initDb();
  const member = (name) => insert('users', { username: name, password_hash: 'x', role: 'member', share_token: `share-${name}` });
  const me = await member('a');
  const other = await member('b');
  const buy = (user, name, price, more = {}) => insert('sealed_purchases', { user_id: user, product_name: name, game: 'mtg', unit_price: price, quantity: 1, ...more });
  const unit = (purchase, more = {}) => insert('sealed_units', { purchase_id: purchase, opened_at: '2026-11-11', ...more });
  await insert('card_cache', { id: 'usd', name: 'usd', game: 'mtg', price_trend: 3, price_normal: 3, price_currency: 'USD' });
  await insert('card_cache', { id: 'eur', name: 'eur', game: 'mtg', price_trend: 2, price_normal: 2, price_currency: 'EUR' });
  const card = (unitId, id = 'usd', more = {}) => insert('collection', { user_id: me, card_id: id, quantity: 1, sealed_unit_id: unitId, game: 'mtg', ...more });
  const deal = (type, user = me) => insert('external_transactions', { user_id: user, contact_name_snapshot: '', transaction_type: type });
  const line = (transaction, row) => insert('external_transaction_items', { transaction_id: transaction, direction: 'given', item_type: 'card', quantity: 1, item_snapshot: '{}', ...row });

  const box = await buy(me, 'Box', 100);
  const boxUnit = await unit(box);
  await card(boxUnit, 'usd', { quantity: 2 });
  await card(boxUnit, 'eur');
  await card(boxUnit, 'usd', { list_type: 'wishlist' });
  const back = await card(boxUnit);
  const sale = await deal('sale');
  await line(sale, { source_sealed_unit_id: boxUnit, sale_price: 12.1, purchase_cost: 1, item_snapshot: JSON.stringify({ card_id: 'eur', name: 'eur', printing: 'Normal' }) });
  // The unit link is gone, the lot in entry_json is not.
  await line(sale, { sale_price: 7.2, entry_json: JSON.stringify({ lot: { sealed_purchase_id: box } }) });
  // Taken back: the copy is in the collection again.
  await line(sale, { source_collection_id: back, source_sealed_unit_id: boxUnit, sale_price: 50 });
  // Traded away with its $5, and a sale of no product at all.
  await line(await deal('trade'), { source_sealed_unit_id: boxUnit, purchase_cost: 5 });
  await line(sale, { sale_price: 99 });
  // Somebody else's sale never counts.
  await line(await deal('sale', other), { source_sealed_unit_id: boxUnit, sale_price: 40 });

  // A pack from that box carries $20 of its price.
  const pack = await buy(me, 'Pack', 20, { source_unit_id: boxUnit });
  await unit(pack, { opened_at: null });

  // One sold sealed, one still here, one another member claimed.
  const bundle = await buy(me, 'Bundle', 30);
  await unit(bundle, { opened_at: null });
  await unit(bundle, { claimed_by_user_id: other });
  await line(sale, { item_type: 'sealed', sale_price: 45, purchase_cost: 30, entry_json: JSON.stringify({ purchase: { sealed_purchase_id: bundle } }) });

  const free = await buy(me, 'No price', null);
  await unit(free);
  await unit(await buy(other, 'Theirs', 10));

  const rows = new Map((await sealedGains({ id: me })).map(row => [row.id, row]));
  assert.strictEqual(rows.size, 4, 'only their own purchases');
  assert.deepStrictEqual(rows.get(box), {
    id: box, paid: 75, sold: 2, proceeds: 19.3, left: 4,
    left_value: [{ currency: 'USD', amount: 9 }, { currency: 'EUR', amount: 2 }], sealed: 0,
  });
  assert.deepStrictEqual(rows.get(pack), { id: pack, paid: 20, sold: 0, proceeds: 0, left: 0, left_value: [], sealed: 1 });
  assert.deepStrictEqual(rows.get(bundle), { id: bundle, paid: 60, sold: 1, proceeds: 45, left: 0, left_value: [], sealed: 1 });
  assert.strictEqual(rows.get(free).paid, null);

  // Line by line, the same sales: the last first, one taken back left out.
  const sold = await sealedSales({ id: me }, box);
  assert.deepStrictEqual(sold.map(line => [line.sale_price, line.purchase_cost]), [[7.2, null], [12.1, 1]]);
  assert.strictEqual(sold[1].card.id, 'eur');
  assert.strictEqual(sold[1].entries.length, 1, 'the copy still here');
  assert.deepStrictEqual([sold[0].card, sold[0].entries], [null, []]);
  assert.deepStrictEqual((await sealedSales({ id: me }, bundle)).map(line => line.sale_price), [45]);
  assert.deepStrictEqual((await sealedSales({ id: other }, box)).map(line => line.sale_price), [40], 'each sees their own sales');
  console.log('PASS: what each sealed product has made');
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => new Promise(resolve => db.dbConnection.close(() => {
    for (const suffix of ['', '-wal', '-shm']) {
      try { fs.unlinkSync(tmpDb + suffix); } catch { /* already gone */ }
    }
    resolve();
  })));
