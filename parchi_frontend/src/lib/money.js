/**
 * The API speaks paise (integers). Nothing in this app multiplies rupees as a
 * float, so 3 x 70.00 can never come out as 209.99999.
 */
export const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
export const toRupees = (paise) => Number(paise || 0) / 100;

export function formatInr(paise, { decimals = 'auto' } = {}) {
  const value = toRupees(paise);
  const whole = Number.isInteger(value);
  const digits = decimals === 'auto' ? (whole ? 0 : 2) : decimals;
  return (
    '\u20B9' +
    value.toLocaleString('en-IN', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  );
}

/** Bare number, no symbol -- for the thermal receipt's amount column. */
export const formatAmount = (paise) =>
  toRupees(paise).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** "pack of 50" / "pc" -- short unit text next to a price. */
export function unitLabel(item, { short = false } = {}) {
  if (!item) return '';
  const u = item.unit || 'piece';
  const abbr = { piece: 'pc', gram: 'g', litre: 'L', ml: 'ml', kg: 'kg' }[u] || u;
  if (short) return abbr;
  return item.packSize ? `${u} of ${item.packSize}` : u;
}

/** Units sold in a part: half a kilo, 250 ml. Everything else is counted. */
export const LOOSE_UNITS = ['kg', 'gram', 'litre', 'ml'];
export const isLooseUnit = (unit) => LOOSE_UNITS.includes(unit);

/** "2" / "1.5" -- a quantity with no trailing zeros. */
export const formatQty = (qty) => {
  const n = Math.round(Number(qty || 0) * 1000) / 1000;
  return Number.isInteger(n) ? String(n) : String(n).replace(/0+$/, '').replace(/\.$/, '');
};

/** "1.5 kg" / "2 pc" -- what sits next to a line in the cart. */
export const formatQtyUnit = (qty, item) => `${formatQty(qty)} ${unitLabel(item, { short: true })}`;
