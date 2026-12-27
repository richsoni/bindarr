// The eBay drafts export: the file has the lines and header of eBay's own draft
// template, a title of at most 80 characters, identical copies as one draft, a price in
// dollars, and none of the owner's notes. Plain node + assert.
'use strict';
const assert = require('assert');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const tmpDb = path.join(os.tmpdir(), `bindarr-ebaydrafts-${process.pid}.db`);
const clean = () => ['', '-wal', '-shm'].forEach(suffix => fs.rmSync(tmpDb + suffix, { force: true }));
clean();
process.env.DB_PATH = tmpDb;

const express = require('express');
const db = require('../src/db');
const { saveRates } = require('../src/fxRates');
const { generateExportCSV } = require('../src/utils/csvExporters');
const { treatmentOf } = require('../src/utils/mtgTreatment');
const { readCsv } = require('../src/utils/csvMappers');

const HEADER = 'Action(SiteID=US|Country=US|Currency=USD|Version=1193|CC=UTF-8),Custom label (SKU),Category ID,Title,UPC,Price,Quantity,Item photo URL,Condition ID,Description,Format,C:Game,C:Set,C:Card Name,C:Card Type,C:Rarity,C:Finish,C:Card Number,C:Language,C:Features,C:Manufacturer,C:Attribute/MTG:Color,C:Creature/Monster Type,C:Cost,C:Attack/Power,C:Defense/Toughness';
const read = (csv) => {
  assert.ok(csv.endsWith('\r\n') && !/[^\r]\n/.test(csv), 'Windows line ends, as in the template');
  const lines = csv.split('\r\n');
  assert.strictEqual(lines[0], '#INFO,Version=0.0.2,Template= eBay-draft-listings-template_US,,,,,,,,');
  assert.ok(lines.slice(0, 4).every(line => /^"?#INFO/.test(line)));
  assert.strictEqual(lines[4], HEADER);
  return readCsv(lines.slice(4).join('\r\n')).rows.map(r => r.cells);
};
const card = {
  entry_id: 7, card_id: 'x', game: 'pokemon', name: 'Charizard ex', set_name: '151', collector_number: '199', rarity: 'Rare',
  quantity: 1, condition: 'Near Mint', printing: 'Holofoil', language: 'English', notes: 'paid 5 to Bob', ask_usd: 12.5,
};

async function main() {
  let rows = read(generateExportCSV([card, { ...card, entry_id: 8, quantity: 2 }, { ...card, entry_id: 9, condition: 'Lightly Played' }], 'ebay'));
  assert.match(generateExportCSV([card], 'ebay'), /\r\nDraft,bindarr-7,183454,Charizard ex/, 'no quotes where none are needed');
  assert.strictEqual(rows.length, 2, 'identical copies are one draft');
  assert.strictEqual(rows[0].Title, 'Charizard ex Holofoil 151 #199 NM Pokémon');
  assert.strictEqual(rows[0].Quantity, '3');
  assert.strictEqual(rows[0]['Custom label (SKU)'], 'bindarr-7');
  assert.strictEqual(rows[0]['Category ID'], '183454');
  assert.strictEqual(rows[0].Price, '12.50');
  assert.ok(!JSON.stringify(rows).includes('Bob'), 'notes stay private');

  const title = (fields) => read(generateExportCSV([{ ...card, ...fields }], 'ebay'))[0].Title;
  assert.strictEqual(title({ grader: 'PSA', grade: 10, printing: 'Normal' }), 'Charizard ex 151 #199 PSA 10 Pokémon');
  const marvin = { game: 'mtg', name: 'Marvin, Murderous Mimic', set_name: 'Duskmourn: House of Horror', set_code: 'dsk', collector_number: '253', printing: 'Normal' };
  assert.strictEqual(title(marvin), 'Marvin, Murderous Mimic R Duskmourn: House of Horror DSK 253 NM MTG Magic');
  assert.strictEqual(title({ ...marvin, collector_number: '367', printing: 'Holofoil', treatment: 'Showcase' }),
    'Marvin, Murderous Mimic (Showcase) Foil R Duskmourn: House of Horror DSK 367 NM', 'the game goes first');
  assert.strictEqual(title({ ...marvin, collector_number: '367', printing: 'Holofoil', treatment: 'Borderless Showcase' }),
    'Marvin, Murderous Mimic (Borderless Showcase) Foil R DSK 367 NM MTG Magic', 'then the set');
  const specifics = read(generateExportCSV([{ ...card, ...marvin, printing: 'Holofoil', rarity: 'Mythic', treatment: 'Borderless', type_line: 'Legendary Artifact Creature — Human Toy // Land', types: '["Black","Red"]', mana_cost: '{2}{B}{R}', power: '2', toughness: '3' }], 'ebay'))[0];
  assert.deepStrictEqual(Object.entries(specifics).filter(([column]) => column.startsWith('C:')).map(([, value]) => value),
    ['Magic: The Gathering', 'Duskmourn: House of Horror', 'Marvin, Murderous Mimic', 'Creature', 'Mythic Rare', 'Foil', '253', 'English', 'Borderless', 'Wizards of the Coast', 'Black|Red', 'Human|Toy', '2BR', '2', '3']);
  assert.strictEqual(specifics['Condition ID'], '4000');
  assert.strictEqual(read(generateExportCSV([{ ...card, grader: 'PSA', grade: 10 }], 'ebay'))[0]['Condition ID'], '2750');
  const opt = { game: 'mtg', name: 'Opt', set_name: 'Set', set_code: 'abc', collector_number: '1', rarity: 'Common' };
  assert.strictEqual(title({ ...opt, treatment: 'Showcase, Surge Foil' }), 'Opt (Showcase) (Surge Foil) C Set ABC 1 NM MTG Magic');
  assert.strictEqual(title({ ...opt, printing: 'Normal', treatment: 'Borderless, Galaxy Foil' }), 'Opt (Borderless) C Set ABC 1 NM MTG Magic');
  assert.strictEqual(title({ ...opt, printing: 'Etched', language: 'Japanese', signed: 1 }), 'Opt Foil Etched C Set ABC 1 Japanese Signed NM MTG Magic');
  for (const fields of [{ set_name: 'S'.repeat(70) }, { name: 'N'.repeat(120) }, { name: 'N'.repeat(60), set_name: 'S'.repeat(40) }]) {
    assert.ok(title(fields).length <= 80);
    assert.match(title(fields), /Holofoil.*#199 NM( Pokémon)?$/, 'what the copy is stays');
  }

  assert.strictEqual(treatmentOf({ border_color: 'black', frame: '2015' }), '');
  assert.strictEqual(treatmentOf({ border_color: 'borderless', frame: '2015', frame_effects: ['legendary', 'inverted'], promo_types: ['doubleexposure', 'boosterfun'] }), 'Borderless Showcase');
  assert.strictEqual(treatmentOf({ border_color: 'black', frame: '2015', full_art: true, frame_effects: ['showcase'], promo_types: ['surgefoil', 'universesbeyond'] }), 'Showcase, Surge Foil');
  assert.strictEqual(treatmentOf({ border_color: 'black', frame: '1997', released_at: '2025-01-24' }), 'Retro Frame');
  assert.strictEqual(treatmentOf({ border_color: 'black', frame: '1997', released_at: '2001-10-01' }), '');
  console.log('PASS: titles, merging and private notes');

  await db.initDb();
  await saveRates({ base: 'EUR', date: '2026-12-24', rates: { USD: 1.2 } });
  const user = (await db.run(`INSERT INTO users (username, password_hash, role, share_token) VALUES ('a', 'x', 'member', 'tok')`)).lastID;
  const other = (await db.run(`INSERT INTO users (username, password_hash, role, share_token) VALUES ('b', 'x', 'member', 'tok2')`)).lastID;
  const ids = [];
  for (const [id, owner, price, currency] of [['usd', user, 3, 'USD'], ['eur', user, 10, 'EUR'], ['chf', user, 10, 'CHF'], ['market', user, 3, 'USD'], ['custom', user, 3, 'USD'], ['theirs', other, 3, 'USD']]) {
    await db.run(`INSERT INTO card_cache (id, name, game, set_name, number, price_trend, price_currency) VALUES (?, ?, 'pokemon', 'Set', '1', ?, ?)`, [id, id, price, currency]);
    ids.push((await db.run(`INSERT INTO collection (user_id, card_id, game, quantity, condition, printing, language, market_value, market_value_source) VALUES (?, ?, 'pokemon', 1, 'Near Mint', 'Normal', 'English', ?, ?)`,
      [owner, id, id === 'custom' ? 7.5 : null, id === 'custom' ? 'manual' : null])).lastID);
  }
  const app = express();
  app.use(express.json());
  app.use((req, res, next) => { req.user = { id: user, value_by_condition: 1, condition_factors: null }; next(); });
  app.use('/api', require('../src/routes/importExport'));
  const server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/export?ecosystem=ebay`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ entry_ids: ids }),
  });
  const text = await res.text();
  server.close();
  assert.strictEqual(res.status, 200, text);
  rows = read(text);
  assert.deepStrictEqual(rows.map(r => [r['Custom label (SKU)'], r.Price]),
    [[`bindarr-${ids[0]}`, '3.00'], [`bindarr-${ids[1]}`, '12.00'], [`bindarr-${ids[2]}`, ''], [`bindarr-${ids[3]}`, '3.00'], [`bindarr-${ids[4]}`, '7.50']],
    'a custom value, or the market price, in dollars; nothing without a rate, and only the caller\'s own copies');
  console.log('PASS: ebaydrafts.test.js');
}

main().then(() => { clean(); process.exit(0); }, (err) => { console.error(err); clean(); process.exit(1); });
