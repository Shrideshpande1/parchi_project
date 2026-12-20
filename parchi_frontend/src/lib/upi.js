import QRCode from 'qrcode';
import { toRupees } from './money.js';

/**
 * upi://pay?pa=<vpa>&pn=<shop>&am=<amount>&cu=INR&tn=<bill no>
 * Built the same way the server builds it, so an offline bill and a synced
 * bill produce the identical QR.
 */
export function upiPayload({ upiId, shopName, totalPaise, billNo }) {
  if (!upiId) return null;
  const enc = (v) => encodeURIComponent(String(v));
  const parts = [
    `pa=${upiId}`,
    `pn=${enc(shopName || 'Shop')}`,
    `am=${toRupees(totalPaise).toFixed(2)}`,
    'cu=INR',
  ];
  if (billNo) parts.push(`tn=${enc(`Bill ${billNo}`.replace(/[/']/g, '-'))}`);
  return `upi://pay?${parts.join('&')}`;
}

export const qrDataUrl = (payload, size = 240) =>
  QRCode.toDataURL(payload, {
    width: size,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: { dark: '#111827', light: '#FFFFFF' },
  });

/** 1-bit matrix of the QR, for the thermal printer's raster command. */
export async function qrMatrix(payload) {
  const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
  return { size: qr.modules.size, data: qr.modules.data };
}
