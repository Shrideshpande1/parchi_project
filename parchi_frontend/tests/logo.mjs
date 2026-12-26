import { encodeReceipt, COLS } from '../src/lib/escpos.js';

let pass = 0, fail = 0;
const ok = (n, c, x) => { c ? (pass++, console.log('  ok   ' + n)) : (fail++, console.log('  FAIL ' + n + ' ' + JSON.stringify(x))); };

const bill = {
  billNo: 'X/1', createdAt: new Date('2026-12-26T13:00:00'), customer: {},
  paid: true, paymentMode: 'cash', charges: 0, discount: 0, total: 100,
  lines: [{ itemId: '1', name: 'A', unit: 'piece', qty: 1, price: 100, amount: 100 }],
};
const RASTER = [0x1d, 0x76, 0x30, 0x00];
const hasRaster = (b) => {
  for (let i = 0; i < b.length - 8; i++)
    if (RASTER.every((v, k) => b[i + k] === v)) return i;
  return -1;
};

// no DOM in Node, so monoBitmap bails and the receipt must still encode
const plain = await encodeReceipt({ bill, shop: { name: 'S' } });
ok('a shop with no logo encodes', plain.length > 0);
ok('no logo means no raster block', hasRaster(plain) === -1);

const withLogo = await encodeReceipt({ bill, shop: { name: 'S', logoUrl: 'https://x/y.png' } });
ok('an unreachable logo does not break the receipt', withLogo.length > 0, withLogo.length);
ok('the bill still prints without it', hasRaster(withLogo) === -1);

// the raster header a 384-wide logo must produce
const { Encoder } = await import('../src/lib/escpos.js');
if (Encoder) {
  const e = new Encoder();
  e.image({ width: 384, height: 96, data: new Uint8Array(384 * 96).fill(1) }, 1);
  const b = e.build();
  const at = hasRaster(b);
  ok('a full-width logo emits a raster block', at === 0, at);
  ok('48 bytes per row (384 dots)', b[4] === 48 && b[5] === 0, [b[4], b[5]]);
  ok('96 rows', b[6] === 96 && b[7] === 0, [b[6], b[7]]);
  ok('payload is 48 x 96 bytes', b.length === 8 + 48 * 96, b.length);
} else {
  console.log('  -- Encoder not exported, header check skipped');
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
