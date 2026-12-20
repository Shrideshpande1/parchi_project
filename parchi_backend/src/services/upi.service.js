import { toRupees } from '../utils/money.js';

/**
 * upi://pay?pa=<vpa>&pn=<shop>&am=<amount>&cu=INR&tn=<note>
 * The phone renders this string as the QR on the receipt.
 */
export function upiPayload({ upiId, shopName, totalPaise, billNo }) {
  if (!upiId) return null;

  // Built by hand rather than with URLSearchParams: that encodes `@` as %40
  // and spaces as `+`, which several UPI apps refuse to parse.
  const enc = (v) => encodeURIComponent(String(v)).replace(/%20/g, '%20');
  const parts = [
    `pa=${upiId}`,
    `pn=${enc(shopName || 'Shop')}`,
    `am=${toRupees(totalPaise).toFixed(2)}`,
    'cu=INR',
  ];
  if (billNo) parts.push(`tn=${enc(`Bill ${billNo}`.replace(/[/']/g, '-'))}`);
  return `upi://pay?${parts.join('&')}`;
}
