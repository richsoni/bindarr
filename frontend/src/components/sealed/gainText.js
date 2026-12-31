import { priceText } from '../../utils/formatPrice';

// The word joiner keeps the sign on the amount's line.
export const signed = (amount) => `${amount < 0 ? '−' : '+'}\u2060${priceText(Math.abs(amount))}`;
export const percent = (gain, paid) => (gain == null || !(paid > 0) ? null
  : `${gain < 0 ? '−' : '+'}${Math.abs(gain / paid * 100).toFixed(1)}%`);
