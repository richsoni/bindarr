// Which preconstructed deck (mtgjsonApi) a sealed product is, by name: TCGplayer sells
// "FINAL FANTASY Commander Deck - FINAL FANTASY VII Limit Break", and MTGJSON lists
// "Limit Break (FINAL FANTASY VII)".
const { fold } = require('../../../shared/cardFind.mjs');

const wordsOf = (text) => fold(String(text || '')).replace(/['’]/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
// Several decks in one, or none: what is in a booster nobody knows.
const NOT_ONE = /\b(booster|prerelease|token|case|display|set of|bundle|both|all \d+|\d+ decks|decks)\b/i;
// In the names of too many products to say which one it is.
const PLAIN = new Set(['commander', 'deck', 'the', 'of', 'and', 'a', 'edition', 'magic', 'gathering', 'set', 'starter', 'theme', 'intro', 'pack', 'kit', 'box', 'secret', 'lair', 'drop', 'planeswalker', 'challenger', 'duel', 'decks', 'universes', 'beyond']);

const EDITION = /\s*-\s*[^-]*\bedition\s*$/i;

// `decks` are listDecks' with their `set_name`. Null when none fits, or several do as well.
function matchPrecon(decks, productName, setName = '') {
  productName = String(productName || '').slice(0, 300);
  if (NOT_ONE.test(productName)) return null;
  const product = ` ${wordsOf(productName).join(' ')} `;
  const ending = ` ${wordsOf(productName.replace(EDITION, '')).join(' ')}`;
  const around = new Set([...wordsOf(productName), ...wordsOf(setName)]);
  let best = [];
  let top = null;
  for (const deck of decks) {
    const own = wordsOf(deck.name.replace(/\([^)]*\)/g, ' '));
    if (!own.some(w => !PLAIN.has(w)) || !product.includes(` ${own.join(' ')} `)) continue;
    // The whole name has to be there; what is in brackets, and the set, tell two apart.
    const more = new Set([...wordsOf(deck.name), ...wordsOf(deck.set_name)].filter(w => !own.includes(w) && !PLAIN.has(w)));
    const shared = [...more].filter(w => around.has(w)).length;
    // One word can be there by chance: the set has to agree, or a drop's name end in it.
    if (own.length < 2 && !shared && !(deck.type === 'Secret Lair Drop' && ending.endsWith(` ${own[0]}`))) continue;
    const score = [own.length, shared, -more.size];
    const order = top ? score.map((n, i) => n - top[i]).find(Boolean) || 0 : 1;
    if (order > 0) { top = score; best = [deck]; } else if (order === 0) best.push(deck);
  }
  return best.length === 1 ? best[0] : null;
}

// The one finish of a Secret Lair drop, which is sold in each and listed once. Null where
// the name does not say, and for a deck, whose list says it card by card.
function dropFinish(deck, productName) {
  if (deck.type !== 'Secret Lair Drop' || !/\bfoil\b/i.test(productName)) return null;
  return /non-?\s?foil/i.test(productName) ? 'Normal' : 'Holofoil';
}

module.exports = { matchPrecon, dropFinish };
