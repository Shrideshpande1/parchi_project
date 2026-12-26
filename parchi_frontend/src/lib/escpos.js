import { qrMatrix } from './upi.js';
import { monoBitmap } from './mono.js';
import { imgSrc } from './photos.js';
import { formatAmount, formatQty } from './money.js';
import { receiptStamp } from './format.js';

/**
 * A small ESC/POS encoder for 58mm paper (32 characters per line at Font A).
 * Only the commands a receipt needs: alignment, emphasis, double height,
 * a raster image for the UPI QR, and the cut.
 */
export const COLS = 32;

const ESC = 0x1b;
const GS = 0x1d;

class Encoder {
  constructor() {
    this.chunks = [];
  }
  raw(bytes) {
    this.chunks.push(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    return this;
  }
  /**
   * CP437 by default: Devanagari cannot be printed on a plain ESC/POS printer,
   * so callers pass transliterated or English text for the paper copy.
   */
  text(str = '') {
    const clean = String(str).replace(/[^\x20-\x7E\n]/g, '');
    const out = new Uint8Array(clean.length);
    for (let i = 0; i < clean.length; i += 1) out[i] = clean.charCodeAt(i) & 0xff;
    return this.raw(out);
  }
  init() { return this.raw([ESC, 0x40]); }
  align(mode) { return this.raw([ESC, 0x61, { left: 0, center: 1, right: 2 }[mode] ?? 0]); }
  bold(on) { return this.raw([ESC, 0x45, on ? 1 : 0]); }
  /** size 0 = normal, 1 = double height, 2 = double width + height */
  size(n) {
    const map = { 0: 0x00, 1: 0x01, 2: 0x11 };
    return this.raw([GS, 0x21, map[n] ?? 0x00]);
  }
  feed(n = 1) { return this.raw([ESC, 0x64, n]); }
  line(str = '') { return this.text(str).raw([0x0a]); }
  rule(ch = '-') { return this.line(ch.repeat(COLS)); }
  cut() { return this.feed(3).raw([GS, 0x56, 0x42, 0x00]); }

  /** Two columns on one line: label on the left, amount right-aligned. */
  pair(left, right) {
    const l = String(left);
    const r = String(right);
    const gap = Math.max(1, COLS - l.length - r.length);
    return this.line(l.slice(0, COLS - r.length - 1) + ' '.repeat(gap) + r);
  }

  /**
   * GS v 0 raster bitmap: the UPI QR, and the shop's logo.
   *
   * `matrix` is one byte per pixel, non-zero meaning black. A square QR gives
   * `size`; a logo gives `width` and `height`, because a shop's mark is not
   * square and squashing it to fit looks like a mistake.
   */
  image(matrix, scale = 4) {
    const { data } = matrix;
    const srcW = matrix.width ?? matrix.size;
    const srcH = matrix.height ?? matrix.size;
    const px = srcW * scale;
    const rows = srcH * scale;
    const bytesPerRow = Math.ceil(px / 8);
    const bitmap = new Uint8Array(bytesPerRow * rows);

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < px; x += 1) {
        const on = data[Math.floor(y / scale) * srcW + Math.floor(x / scale)];
        if (on) bitmap[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }

    return this.raw([
      GS, 0x76, 0x30, 0x00,
      bytesPerRow & 0xff, (bytesPerRow >> 8) & 0xff,
      rows & 0xff, (rows >> 8) & 0xff,
    ]).raw(bitmap);
  }

  build() {
    const total = this.chunks.reduce((n, c) => n + c.length, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const c of this.chunks) {
      out.set(c, at);
      at += c.length;
    }
    return out;
  }
}

/** Latin fallback so a Devanagari name still prints something readable. */
const asciiOnly = (s = '') => String(s).replace(/[^\x20-\x7E]/g, '').trim();

/**
 * Lays out the receipt exactly like the 58mm mockup: shop header, bill meta,
 * item table, total, UPI QR, footer.
 */
export async function encodeReceipt({ bill, shop, upi }) {
  const e = new Encoder();
  e.init();

  e.align('center');

  // The logo never reached the paper before: only the QR was ever rasterised,
  // so a shop that had uploaded one still printed a plain text header.
  if (shop.logoUrl) {
    try {
      // The head is 384 dots across. Capping the logo at 192 printed every
      // shop's mark at half the paper's width, which is worst for a wide one:
      // a banner-shaped logo came out a thin strip. monoBitmap fits inside the
      // box without stretching and never scales up, so a tall or small logo is
      // unaffected by the wider cap.
      const logo = await monoBitmap(imgSrc(shop.logoUrl), { width: 384, height: 120 });
      if (logo) e.image(logo, 1).feed(1);
    } catch {
      // no logo is better than no bill
    }
  }

  e.bold(true).size(1);
  e.line(asciiOnly(shop.name).toUpperCase().slice(0, COLS));
  e.size(0).bold(false);
  if (shop.address) wrap(asciiOnly(shop.address), COLS).forEach((l) => e.line(l));
  if (shop.phone) e.line(`Ph: ${asciiOnly(shop.phone)}`);

  e.align('left').rule('-');
  e.pair(`Bill: ${bill.billNo}`, receiptStamp(bill.createdAt));
  if (bill.customer?.name || bill.customer?.phone) {
    e.line(asciiOnly([bill.customer.name, bill.customer.phone].filter(Boolean).join(' · ')).slice(0, COLS));
  }
  e.rule('-');

  e.pair('#  ITEM', 'QTY   AMT');
  e.rule('-');
  // Numbered so the shopkeeper and the customer can count the lines down the
  // paper without re-reading the names. The number sits in its own 3-column
  // gutter and wrapped names line up under the first one, not under the digit.
  const SNO = 3;
  bill.lines.forEach((l, i) => {
    const no = `${i + 1}.`.padEnd(SNO, ' ');
    const parts = wrap(asciiOnly(l.name) || 'Item', COLS - SNO);
    parts.forEach((part, k) => e.line((k === 0 ? no : ' '.repeat(SNO)) + part));
    const unit = l.packSize ? `${l.unit}/${l.packSize}` : l.unit;
    const rate = `${' '.repeat(SNO)}@${formatAmount(l.price)}/${asciiOnly(unit)}${l.priceChanged ? '*' : ''}`;
    e.pair(rate, `${formatQty(l.qty)}  ${formatAmount(l.amount)}`);
  });
  e.rule('-');

  if (bill.charges) e.pair('Extra charge', formatAmount(bill.charges));
  if (bill.discount) e.pair('Discount', `-${formatAmount(bill.discount)}`);

  const count = formatQty(bill.lines.reduce((n, l) => n + l.qty, 0));
  const reprinted = bill.lines.some((l) => l.priceChanged);
  e.bold(true).size(1);
  e.pair(`TOTAL(${count})`, formatAmount(bill.total));
  e.size(0).bold(false);
  e.line(`Paid by: ${bill.paid ? bill.paymentMode.toUpperCase() : 'UDHAAR (UNPAID)'}`);
  if (reprinted) e.line("* today's rate");
  e.rule('-');

  if (upi) {
    e.align('center');
    e.image(await qrMatrix(upi), 4);
    e.feed(1);
    e.line(`Scan & Pay ${formatAmount(bill.total)}`);
    e.line(asciiOnly(shop.upiId));
    e.align('left').rule('-');
  }

  e.align('center');
  wrap(asciiOnly(shop.billFooter) || 'Thank you! Visit again', COLS).forEach((l) => e.line(l));
  e.align('left').cut();

  return e.build();
}

function wrap(text, width) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > width) {
      if (line) lines.push(line.trim());
      line = w.slice(0, width);
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

export { Encoder };
