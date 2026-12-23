import test from 'node:test';
import assert from 'node:assert/strict';
import { tcgplayerImageUrl } from './cardArt.js';

test("TCGplayer's picture of a card, by its product id", () => {
  assert.equal(tcgplayerImageUrl(512345), 'https://tcgplayer-cdn.tcgplayer.com/product/512345_400w.jpg');
  assert.equal(tcgplayerImageUrl('512345'), 'https://tcgplayer-cdn.tcgplayer.com/product/512345_400w.jpg');
  for (const id of [null, undefined, '', 0, -3, 1.5, 'abc']) assert.equal(tcgplayerImageUrl(id), null, String(id));
});
