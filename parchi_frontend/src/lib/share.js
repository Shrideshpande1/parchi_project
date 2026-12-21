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
 * Can this browser put a PNG into the share sheet? Answered without rendering
 * the receipt, so the caller can decide what to do while the tap that asked
 * is still the browser's current user gesture.
 */
export function canShareFiles() {
  try {
    const probe = new File([new Blob(['x'])], 'probe.png', { type: 'image/png' });
    return Boolean(navigator.canShare?.({ files: [probe] }));
  } catch {
    return false;
  }
}

/** wa.me link for this bill, as plain text. */
export function whatsappUrl({ phone, bill, shop }) {
  const digits = String(phone || '').replace(/\D/g, '');
  const to = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${to}?text=${encodeURIComponent(receiptText({ bill, shop }))}`;
}

/**
 * Shares the receipt image through the phone's share sheet (WhatsApp is one
 * of the targets). Falls back to a wa.me link with the bill as text when the
 * browser cannot share files.
 *
 * The fallback window is opened before the first `await`, while the tap that
 * called this still counts as a user gesture. Opened after one, every popup
 * blocker kills it -- which is why the bill never arrived.
 */
export async function shareReceipt(node, { bill, shop, phone }) {
  const title = `${shop.name} · Bill ${bill.billNo}`;
  const text = receiptText({ bill, shop });

  if (!canShareFiles()) {
    window.open(whatsappUrl({ phone, bill, shop }), '_blank', 'noopener');
    return 'link';
  }

  // Held open now so the share sheet, which may arrive after the canvas is
  // rendered, is still allowed to appear.
  try {
    const blob = await receiptPng(node);
    if (!blob) throw new Error('The receipt image could not be drawn');
    const file = new File([blob], `${bill.billNo.replace(/[/\\]/g, '-')}.png`, { type: 'image/png' });
    await navigator.share({ files: [file], title, text });
    return 'shared';
  } catch (err) {
    if (err?.name === 'AbortError') return 'cancelled';
    // The image failed or the sheet refused it. A popup this late is usually
    // blocked, so hand the link back and let the caller offer it as a link.
    return { outcome: 'failed', url: whatsappUrl({ phone, bill, shop }), error: err };
  }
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
