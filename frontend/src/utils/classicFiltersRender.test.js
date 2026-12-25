// The 1.0 filters (components/cards/ClassicFilters.jsx), which Settings > Look turns on
// for the Cards page (utils/classicFilters.js): every filter at once, from the same
// filter list and values as the 2.0 panel.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { installBrowserGlobals, startRenderer } from './renderHarness.js';

installBrowserGlobals();

let renderer;
const load = (path) => renderer.load(path);
const render = (Component, props) => renderer.render(Component, props).replace(/<!-- -->/g, '');
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const noop = () => {};

before(async () => { renderer = await startRenderer(); });
after(async () => { await renderer?.close(); });

test('the setting is off until turned on, on this device', async () => {
  const { classicFilters, setClassicFilters } = await load('/src/utils/classicFilters.js');
  assert.equal(classicFilters(), false);
  setClassicFilters(true);
  assert.equal(classicFilters(), true);
  setClassicFilters(false);
  assert.equal(classicFilters(), false);
});

test('every filter is drawn at once, set to what the view says', async () => {
  const { default: ClassicFilters } = await load('/src/components/cards/ClassicFilters.jsx');
  const { FILTERS, DISPLAY, readView } = await load('/src/utils/cardsView.js');
  const rows = [
    { entry_id: 1, card_id: 'a', name: 'Pikachu', game: 'pokemon', set_name: 'Base', rarity: 'Common', condition: 'Near Mint', printing: 'Normal', language: 'English', types: ['Lightning'], tag_ids: [3], location_id: 5, sealed_unit_id: 9, sealed_product_name: 'Autozone Bulk' },
    { entry_id: 2, card_id: 'b', name: 'Mew', game: 'pokemon', set_name: 'Jungle', rarity: 'Rare', condition: 'Lightly Played', printing: 'Holofoil', language: 'English', types: ['Psychic'], tag_ids: [] },
  ];
  const view = readView({ ...FILTERS, ...DISPLAY, rarityFilter: ['Rare'], tagFilter: [3], minPriceFilter: '2', tradeOnly: true, searchFilter: 'mew' });
  const html = render(ClassicFilters, {
    view, set: noop, clear: noop, rows, places: [{ id: 5, name: 'Kanto Binder' }], tags: [{ id: 3, name: 'listed' }], game: 'pokemon', on: 5,
  });
  const text = plain(html);
  for (const label of ['Set', 'Rarity', 'Condition', 'Tags', 'Pulled from', 'Clear filters', 'For trade']) {
    assert.ok(text.includes(label) || html.includes(label), `shows ${label}`);
  }
  assert.match(html, /value="mew"/, 'the typed words');
  assert.match(html, /value="2"/, 'the lowest price');
  assert.ok((html.match(/type="checkbox"/g) || []).length >= 6, 'trade, favorites, decks, duplicates, spares and stacking as ticks');
  assert.match(text, /Rare/, 'a dropdown with one value on names it');
});
