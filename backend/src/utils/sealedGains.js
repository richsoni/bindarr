// What each sealed product somebody bought has made so far: what they paid, what its
// cards and units sold for, and what is left of it today.
//
//   - Sold: the lines of their sales (external_transaction_items) whose copy came out
//     of one of its units, or that were a unit of it. A sale taken back doesn't count
//     (utils/sales backInCollectionSql). The line's own unit link goes when the unit
//     is deleted, so the lot kept in entry_json (utils/saleEntry) stands in for it.
//   - Paid: every unit of theirs, the sold ones included. A product unboxed from
//     another one carries its share of the price, which its parent then doesn't, and a
//     card traded or given away takes its price paid with it. So the rows add up.
//   - Left: the linked cards still in the collection, one sum per currency (the app
//     converts them), and the units still sealed.
//
// The phone runs this too: db and plain JavaScript only.
'use strict';

const db = require('../db');
const { backInCollectionSql, cents, money } = require('./sales');
const { copyValue, valuationOf } = require('./priceHelpers');

// Which purchase a line `i` came out of, its unit joined as `u`.
const PURCHASE_OF_LINE = `COALESCE(u.purchase_id,
              json_extract(i.entry_json, '$.lot.sealed_purchase_id'),
              json_extract(i.entry_json, '$.purchase.sealed_purchase_id'))`;

async function sealedGains(user) {
  const purchases = await db.all(
    `SELECT p.id, p.unit_price, source.purchase_id AS parent_id,
            COUNT(u.id) AS units,
            SUM(CASE WHEN u.id IS NOT NULL AND u.opened_at IS NULL THEN 1 ELSE 0 END) AS sealed
       FROM sealed_purchases p
       LEFT JOIN sealed_units source ON source.id = p.source_unit_id
       LEFT JOIN sealed_units u ON u.purchase_id = p.id
        AND (u.claimed_by_user_id IS NULL OR u.claimed_by_user_id = p.user_id)
      WHERE p.user_id = ?
      GROUP BY p.id`,
    [user.id]
  );
  const rows = new Map(purchases.map(p => [p.id, {
    id: p.id,
    parent: p.parent_id,
    paidKnown: p.unit_price != null,
    gross: cents(p.unit_price) * p.units,
    away: 0,
    proceeds: 0,
    sold: 0,
    sealed: Number(p.sealed) || 0,
    left: 0,
    values: new Map(),
  }]));

  const lines = await db.all(
    `SELECT t.transaction_type AS type, i.item_type, i.quantity, i.sale_price, i.purchase_cost,
            ${PURCHASE_OF_LINE} AS purchase_id
       FROM external_transaction_items i
       JOIN external_transactions t ON t.id = i.transaction_id
       LEFT JOIN sealed_units u ON u.id = i.source_sealed_unit_id
      WHERE t.user_id = ? AND i.direction = 'given' AND NOT ${backInCollectionSql('i', 't.user_id')}
     UNION ALL
     SELECT 'trade', i.item_type, i.quantity, NULL, i.purchase_cost, u.purchase_id
       FROM user_transfer_items i
       JOIN user_transfers t ON t.id = i.transfer_id
       JOIN sealed_units u ON u.id = i.source_sealed_unit_id
      WHERE i.from_user_id = ? AND t.status = 'accepted' AND i.item_type = 'card'`,
    [user.id, user.id]
  );
  for (const line of lines) {
    const row = rows.get(line.purchase_id);
    if (!row) continue;
    const copies = Number(line.quantity) || 1;
    if (line.type === 'sale') {
      row.sold += copies;
      row.proceeds += cents(line.sale_price) * copies;
      // A sold unit has left its purchase, so what it cost is added back here.
      if (line.item_type === 'sealed') row.gross += cents(line.purchase_cost) * copies;
    } else if (line.item_type === 'card') {
      row.away += cents(line.purchase_cost) * copies;
    }
  }

  const cards = await db.all(
    `SELECT u.purchase_id, c.quantity, c.condition, c.printing, c.grader, c.grade, c.market_value, c.proxy,
            cc.price_trend, cc.price_normal, cc.price_holofoil, cc.price_reverse_holofoil,
            cc.price_1st_edition, cc.price_etched, COALESCE(cc.price_currency, 'USD') AS currency
       FROM collection c
       JOIN sealed_units u ON u.id = c.sealed_unit_id
       JOIN card_cache cc ON cc.id = c.card_id
      WHERE c.user_id = ? AND c.list_type = 'collection'`,
    [user.id]
  );
  const valuation = valuationOf(user);
  for (const card of cards) {
    const row = rows.get(card.purchase_id);
    if (!row) continue;
    const copies = Math.max(1, Number(card.quantity) || 1);
    row.left += copies;
    const value = cents(copyValue(card, valuation)) * copies;
    if (value > 0) row.values.set(card.currency, (row.values.get(card.currency) || 0) + value);
  }

  const unboxed = new Map();
  for (const row of rows.values()) {
    if (rows.has(row.parent)) unboxed.set(row.parent, (unboxed.get(row.parent) || 0) + row.gross);
  }
  return [...rows.values()].map(row => ({
    id: row.id,
    paid: row.paidKnown ? money(Math.max(0, row.gross - row.away - (unboxed.get(row.id) || 0))) : null,
    sold: row.sold,
    proceeds: money(row.proceeds),
    left: row.left,
    left_value: [...row.values].map(([currency, amount]) => ({ currency, amount: money(amount) })),
    sealed: row.sealed,
  }));
}

// What one member sold out of a purchase, the last sale first: the lines sealedGains adds
// up as sold. `card` is what the app knows of the card today (null for a unit sold
// sealed), `entries` the copies of it they still have.
async function sealedSales(user, purchaseId) {
  const lines = await db.all(
    `SELECT i.id, i.item_type, i.quantity, i.sale_price, i.purchase_cost, i.item_snapshot, t.completed_at AS sold_at
       FROM external_transaction_items i
       JOIN external_transactions t ON t.id = i.transaction_id
       LEFT JOIN sealed_units u ON u.id = i.source_sealed_unit_id
      WHERE t.user_id = ? AND t.transaction_type = 'sale' AND i.direction = 'given'
        AND ${PURCHASE_OF_LINE} = ? AND NOT ${backInCollectionSql('i', 't.user_id')}
      ORDER BY t.completed_at DESC, i.id DESC`,
    [user.id, purchaseId]
  );
  const known = lines.map(line => ({ ...line, item: JSON.parse(line.item_snapshot || '{}') }));
  const ids = JSON.stringify([...new Set(known.map(line => line.item.card_id).filter(Boolean))]);
  const cards = new Map((await db.all(`SELECT * FROM card_cache WHERE id IN (SELECT value FROM json_each(?))`, [ids])).map(card => [card.id, card]));
  const copies = new Map();
  for (const copy of await db.all(
    `SELECT id, card_id FROM collection WHERE user_id = ? AND list_type = 'collection' AND card_id IN (SELECT value FROM json_each(?))`,
    [user.id, ids]
  )) copies.set(copy.card_id, [...(copies.get(copy.card_id) || []), copy.id]);
  return known.map(({ item, ...line }) => ({
    id: line.id,
    sold_at: line.sold_at,
    quantity: Number(line.quantity) || 1,
    sale_price: line.sale_price,
    purchase_cost: line.purchase_cost,
    name: item.name || item.product_name || null,
    set_name: item.set_name || null,
    number: item.number || null,
    printing: item.printing || null,
    language: item.language || null,
    game: item.game || null,
    card: cards.get(item.card_id) || null,
    entries: copies.get(item.card_id) || [],
  }));
}

module.exports = { sealedGains, sealedSales };
