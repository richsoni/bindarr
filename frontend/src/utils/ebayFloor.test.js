import test from 'node:test';
import assert from 'node:assert/strict';
import { EBAY_GAP, ebayFloor, inEbayGap } from './ebayFloor.js';

// What is left of a sale at `price`, worked out the other way round.
const left = (price, paid) => price - price * 1.08 * 0.1325 - (price > 10 ? 0.4 : 0.3) - (price > 20 ? 6 : 0.78) - paid;

test('at the floor nothing is lost, and a cent below it something is', () => {
  for (const paid of [0, 0.25, 1, 3.09, 4.13, 7.4, 7.5, 7.6, 10.29, 15.9, 16, 40, 250]) {
    const floor = ebayFloor(paid);
    assert.ok(left(floor, paid) >= -1e-6, `${paid}: ${floor} covers it`);
    assert.ok(left(floor - 0.01, paid) < 0 || floor - 0.01 <= 10 && floor > 10, `${paid}: ${floor} is the lowest`);
  }
  assert.equal(ebayFloor(0), 1.27, 'a free card still costs a fee and an envelope');
  assert.equal(ebayFloor(3.09), 4.87);
});

test('over $20 a card needs a package, so no floor is a little over $20', () => {
  assert.equal(ebayFloor(15.95), 20, 'the most an envelope covers');
  assert.equal(ebayFloor(15.96), 26.1, 'a cent more, and it takes a package');
  for (let cents = 0; cents <= 6000; cents++) {
    const floor = ebayFloor(cents / 100);
    assert.ok(floor <= 20 || floor > 26, `${cents / 100}: ${floor}`);
    // Wherever the floor skips to, no price from $20 up to it would have covered the card.
    if (floor > 26 && floor < 27) assert.ok(left(20, cents / 100) < 0 && left(floor - 0.01, cents / 100) < 0);
  }
});

test('a price in the gap leaves less than $20 does, and the one after it does not', () => {
  assert.deepEqual(EBAY_GAP, [20, 26.1]);
  assert.ok(left(26.09, 0) < left(20, 0) && left(26.1, 0) >= left(20, 0));
  assert.deepEqual([20, 20.01, 26.09, 26.1].map(inEbayGap), [false, true, true, false]);
});
