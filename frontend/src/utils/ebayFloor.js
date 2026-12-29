// The lowest price a card can sell for on ebay.com without losing money, with free
// shipping in an eBay Standard Envelope and no store, in US dollars.
//
// eBay's share for trading cards (ebay.com/help id=4822, read 2026-12-29) is 13.25% of
// all the buyer pays, sales tax too, and a fee per order that is higher over $10. The
// tax differs by buyer; 8% is a usual one.
const SHARE = 0.1325;
const SALES_TAX = 0.08;
const ORDER_FEE = 0.30;
const ORDER_FEE_OVER_10 = 0.40;
const ENVELOPE = 0.78; // 1 oz

// Rounded up: a cent less would be a loss.
export function ebayFloor(paid) {
  const priceWith = (fee) => Math.ceil(((Number(paid) || 0) + ENVELOPE + fee) / (1 - SHARE * (1 + SALES_TAX)) * 100 - 1e-6) / 100;
  const price = priceWith(ORDER_FEE);
  return price > 10 ? priceWith(ORDER_FEE_OVER_10) : price;
}
