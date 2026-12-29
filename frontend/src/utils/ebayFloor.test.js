import test from 'node:test';
import assert from 'node:assert/strict';
import { ebayFloor } from './ebayFloor.js';

// What is left of a sale at `price`, worked out the other way round.
const left = (price, paid) => price - price * 1.08 * 0.1325 - (price > 10 ? 0.4 : 0.3) - 0.78 - paid;

test('at the floor nothing is lost, and a cent below it something is', () => {
  for (const paid of [0, 0.25, 1, 3.09, 4.13, 7.4, 7.5, 7.6, 10.29]) {
    const floor = ebayFloor(paid);
    assert.ok(left(floor, paid) >= -1e-6, `${paid}: ${floor} covers it`);
    assert.ok(left(floor - 0.01, paid) < 0 || floor - 0.01 <= 10 && floor > 10, `${paid}: ${floor} is the lowest`);
  }
  assert.equal(ebayFloor(0), 1.27, 'a free card still costs a fee and an envelope');
  assert.equal(ebayFloor(3.09), 4.87);
});
