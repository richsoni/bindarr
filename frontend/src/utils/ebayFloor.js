// The lowest price a card can sell for on ebay.com without losing money, one card to an
// order, with free shipping and no store, in US dollars.
//
// eBay's share for trading cards (ebay.com/help id=4822, read 2026-12-29) is 13.25% of
// all the buyer pays, sales tax too, and a fee per order that is higher over $10. The
// tax differs by buyer; 8% is a usual one.
const SHARE = 0.1325;
const SALES_TAX = 0.08;
const ORDER_FEE = 0.30;
const ORDER_FEE_OVER_10 = 0.40;
// An eBay Standard Envelope takes a card sold for $20 at most, before tax (ebay.com/help
// id=5308). Over that it goes as a package, so a price a little over $20 leaves less than
// $20 does, and the floor skips those: none is between $20 and about $26.
const ENVELOPE = 0.78; // 1 oz
const ENVELOPE_MOST = 20;
// USPS Ground Advantage, a few ounces. eBay publishes no rate and it differs by distance:
// this is an estimate.
const PACKAGE = 6;

const KEPT = 1 - SHARE * (1 + SALES_TAX);
const up = (price) => Math.ceil(price * 100 - 1e-6) / 100;

// The prices to skip: between these two a sale leaves less than one at the first.
export const EBAY_GAP = [ENVELOPE_MOST, up(ENVELOPE_MOST + (PACKAGE - ENVELOPE) / KEPT)];
export const inEbayGap = (price) => price > EBAY_GAP[0] && price < EBAY_GAP[1];

// Rounded up: a cent less would be a loss.
export function ebayFloor(paid) {
  const priceWith = (postage, fee) => up(((Number(paid) || 0) + postage + fee) / KEPT);
  const small = priceWith(ENVELOPE, ORDER_FEE);
  if (small <= 10) return small;
  const enveloped = priceWith(ENVELOPE, ORDER_FEE_OVER_10);
  return enveloped <= ENVELOPE_MOST ? enveloped : priceWith(PACKAGE, ORDER_FEE_OVER_10);
}
