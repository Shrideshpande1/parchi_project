import { formatInr, formatQty } from './money.js';

/** Renders the on-screen receipt card to a PNG blob. */
async function receiptCanvas(node) {
  const { default: html2canvas } = await import('html2canvas');
  return html2canvas(node, {
    backgroundColor: '#FFFFFF',
    scale: Math.min(3, window.devicePixelRatio * 2 || 2),
    useCORS: true,
    logging: false,
  });
}

export async function receiptPng(node) {
  const canvas = await receiptCanvas(node);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png', 0.95));
}

/** A 58mm-wide, auto-height PDF of the receipt. */
export async function downloadPdf(node, filename = 'bill.pdf') {
  const { jsPDF } = await import('jspdf');
  const canvas = await receiptCanvas(node);
  const widthMm = 58;
  const heightMm = (canvas.height / canvas.width) * widthMm;

  const pdf = new jsPDF({ unit: 'mm', format: [widthMm, heightMm], orientation: 'portrait' });
  pdf.addImage(canvas.toDataURL('image/png', 0.95), 'PNG', 0, 0, widthMm, heightMm);
  pdf.save(filename);
}

/**
 * Shares the receipt image through the phone's share sheet (WhatsApp is one
 * of the targets). Falls back to a wa.me link with the bill as text when the
 * browser cannot share files.
 */
export async function shareReceipt(node, { bill, shop, phone }) {
  const title = `${shop.name} · Bill ${bill.billNo}`;
  const text = receiptText({ bill, shop });

  try {
    const blob = await receiptPng(node);
    const file = new File([blob], `${bill.billNo.replace(/[/\\]/g, '-')}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    }
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled';
  }

  const digits = String(phone || '').replace(/\D/g, '');
  const to = digits.length === 10 ? `91${digits}` : digits;
  window.open(`https://wa.me/${to}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  return 'link';
}

/** Plain-text copy of the bill, for the WhatsApp fallback. */
export function receiptText({ bill, shop }) {
  const lines = bill.lines
    .map((l) => `${l.name} ${formatQty(l.qty)} x ${formatInr(l.price)} = ${formatInr(l.amount)}`)
    .join('\n');
  return [
    shop.name,
    shop.address,
    '',
    `Bill ${bill.billNo}`,
    lines,
    bill.charges ? `Extra charge: ${formatInr(bill.charges)}` : null,
    bill.discount ? `Discount: -${formatInr(bill.discount)}` : null,
    `Total: ${formatInr(bill.total)}`,
    bill.paid ? '' : 'Unpaid (udhaar)',
    shop.upiId ? `Pay by UPI: ${shop.upiId}` : null,
    '',
    shop.billFooter || 'Thank you! Visit again',
  ]
    .filter((x) => x !== null && x !== undefined)
    .join('\n');
}
