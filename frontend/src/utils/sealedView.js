// What the Sealed pages work out from the purchases they read, free of React so it can be
// checked with node:test.
import { convertPrice, totalPrices } from './convertPrice.js';
import { marketValueCurrency, unopenedValue } from './sealedValue.js';

export const NO_FILTERS = Object.freeze({ search: '', type: '', status: '', expansions: [] });

export const filterCount = ({ type, status, expansions }) => (type ? 1 : 0) + (status ? 1 : 0) + (expansions.length ? 1 : 0);

export function filterPurchases(purchases, { search, type, status, expansions }) {
  const query = search.trim().toLocaleLowerCase();
  return purchases.filter((p) => {
    // Who it came from, a member or somebody outside Bindarr, is findable by name.
    const text = [
      p.product_name, p.set_name, p.sealed_type, p.store, p.notes, p.contents_note, ...(p.expansions || []),
      p.acquired_transfer_partner, p.acquired_external_contact,
    ].filter(Boolean).join(' ').toLocaleLowerCase();
    if (query && !text.includes(query)) return false;
    if (type && p.sealed_type !== type) return false;
    if (status === 'sealed' && !(p.sealed_count > 0)) return false;
    if (status === 'opened' && !(p.opened_count > 0)) return false;
    return !expansions.length || expansions.some(e => (p.expansions || []).includes(e));
  });
}

// What one is worth now, and what the sealed ones have gained on what was paid for them.
// Each is null when it is not known: no value is neither nothing nor a loss, and a value
// in another currency is only compared where there is a rate.
export function nowAndGain(purchase, currency, fx) {
  if (purchase.market_value == null) return { now: null, gain: null };
  const now = { amount: Number(purchase.market_value), currency: marketValueCurrency(purchase, currency) };
  const converted = convertPrice(now.amount, now.currency, currency, fx);
  const sealed = purchase.sealed_count || 0;
  const gain = converted == null || purchase.unit_price == null || !sealed
    ? null
    : Math.round((converted - Number(purchase.unit_price)) * sealed * 100) / 100;
  return { now, gain };
}

// What the list comes to. `unvalued` counts the sealed units nobody has a value for.
export function sealedTotals(purchases, currency, fx) {
  const sum = (rows, amount) => rows.reduce((total, p) => total + amount(p), 0);
  const own = purchases.filter(p => p.is_owner && p.unit_price != null);
  const sealed = sum(purchases, p => p.sealed_count || 0);
  const unvalued = sum(purchases.filter(p => p.market_value == null), p => p.sealed_count || 0);
  return {
    sealed,
    opened: sum(purchases, p => p.opened_count || 0),
    unvalued,
    value: unvalued < sealed ? unopenedValue(purchases.filter(p => p.market_value != null), currency, fx) : null,
    paidSealed: sum(own, p => Number(p.unit_price) * (p.sealed_count || 0)),
    paidAll: sum(own, p => Number(p.unit_price) * p.quantity),
  };
}

// What came out of an opened unit is worth today, and how far that is ahead of what the
// unit cost. `values` is the server's [{ currency, amount }].
export function openedWorth(values, unitPrice, currency, fx) {
  if (!values?.length) return { worth: null, gain: null };
  const worth = totalPrices(values, currency, fx);
  const gain = worth.total == null || worth.currency !== currency || unitPrice == null
    ? null
    : Math.round((worth.total - Number(unitPrice)) * 100) / 100;
  return { worth, gain };
}

// What a purchase has made, in the display currency: `row` is the server's
// { paid, sold, proceeds, left, left_value, sealed }. `realized` is the
// sales against the whole price paid, `potential` the same with what is left sold too. `worth` is the cards and sealed
// units left, null when a unit has no value or a currency has no rate.
export function gainsOf(row, purchase, currency, fx) {
  const values = [...row.left_value];
  if (row.sealed > 0 && purchase.market_value != null) {
    values.push({ amount: Number(purchase.market_value) * row.sealed, currency: marketValueCurrency(purchase, currency) });
  }
  const left = totalPrices(values, currency, fx);
  const known = (!row.sealed || purchase.market_value != null) && (!values.length || left.currency === currency);
  const worth = known ? left.total ?? 0 : null;
  const realized = row.paid == null ? null : Math.round((row.proceeds - row.paid) * 100) / 100;
  const potential = worth == null || realized == null ? null : Math.round((realized + worth) * 100) / 100;
  return { paid: row.paid, sold: row.sold, proceeds: row.proceeds, left: row.left + row.sealed, worth, realized, potential };
}

// The rows added up. What a row doesn't know counts as nothing and is counted: a product
// with no price paid (`unpaid`) cost nothing, one with no value left (`unvalued`) adds none.
export function gainsTotal(rows) {
  const sum = (key) => Math.round(rows.reduce((total, row) => total + (row[key] ?? 0), 0) * 100) / 100;
  const total = Object.fromEntries(['paid', 'sold', 'proceeds', 'left', 'worth'].map(key => [key, sum(key)]));
  const realized = Math.round((total.proceeds - total.paid) * 100) / 100;
  return {
    ...total,
    realized,
    potential: Math.round((realized + total.worth) * 100) / 100,
    unpaid: rows.filter(row => row.paid == null).length,
    unvalued: rows.filter(row => row.worth == null).length,
  };
}

// The lines sold out of a purchase, each with what all its copies fetched (`got`), had
// cost (`cost`, null when no price was paid) and made, sorted by `by`: 'date' keeps the
// order they came in, the last sale first; anything else puts the most first.
export function soldLines(sales, by = 'date') {
  const lines = sales.map((sale) => {
    const got = Math.round((sale.sale_price || 0) * 100) * sale.quantity / 100;
    const cost = sale.purchase_cost == null ? null : Math.round(sale.purchase_cost * 100) * sale.quantity / 100;
    return { ...sale, got, cost, gain: Math.round((got - (cost ?? 0)) * 100) / 100 };
  });
  return by === 'date' ? lines : lines.sort((a, b) => (b[by] ?? -Infinity) - (a[by] ?? -Infinity));
}

export function soldTotal(lines) {
  const sum = (key) => Math.round(lines.reduce((total, line) => total + (line[key] ?? 0), 0) * 100) / 100;
  return {
    count: sum('quantity'), got: sum('got'), cost: sum('cost'), gain: sum('gain'),
    unpaid: lines.reduce((n, line) => n + (line.cost == null ? line.quantity : 0), 0),
  };
}

export const canOpen = (unit) => !!unit.can_toggle && !unit.opened_at;

// The one "Open one" opens: one claimed already before one still open to anybody.
export const unitToOpen = (units) => units.find(u => canOpen(u) && u.claimed_by_me) || units.find(canOpen) || null;

// A day as the app shows it: '2026-10-03' or a time the database wrote, in the reader's
// words, with the year only when it is not this one.
export function dayText(value, locale, now = new Date()) {
  if (!value) return '';
  const text = String(value);
  const date = new Date(/^\d{4}-\d\d-\d\d$/.test(text) ? `${text}T00:00:00` : /Z|[+-]\d\d:\d\d$/.test(text) ? text : `${text.replace(' ', 'T')}Z`);
  if (Number.isNaN(date.getTime())) return text;
  return new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }).format(date);
}

// Your own unit (bought or claimed by you), which can be sold or offered in a trade.
export const isMine = (unit, purchase) => (unit.claimed_by_user_id == null ? !!purchase.is_owner : !!unit.claimed_by_me);

// What the buyer was shown of another member's list of contents when they saved the
// purchase, which is what opening one adds. Null when the list is their own or an admin's.
export function seenParts(purchase) {
  if (!purchase?.recipe_seen) return null;
  try {
    const parts = JSON.parse(purchase.recipe_seen);
    return Array.isArray(parts) ? parts : null;
  } catch { return null; }
}
