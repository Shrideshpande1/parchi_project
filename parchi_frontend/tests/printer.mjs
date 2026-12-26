/**
 * The Bluetooth printer link, in Node.  npm run test:printer
 *
 * These 58mm modules drop the GATT connection whenever they are idle, and so
 * does Android. The point of this file is that an idle drop is never the end
 * of the pairing: the link comes back on its own, and only Forget stops it.
 */
// Fake Web Bluetooth: a printer that drops the link whenever it feels like it.
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

let connectCalls = 0;
const listeners = {};
const characteristic = { properties: { writeWithoutResponse: true }, writeValueWithoutResponse: async () => {} };
const service = { getCharacteristics: async () => [characteristic] };

const device = {
  id: 'dev-1',
  name: 'Test58',
  addEventListener: (ev, fn) => { (listeners[ev] ||= []).push(fn); },
  gatt: {
    connected: false,
    connect: async () => { connectCalls += 1; device.gatt.connected = true; return { getPrimaryServices: async () => [service] }; },
    disconnect: () => { device.gatt.connected = false; },
  },
};
const drop = () => { device.gatt.connected = false; (listeners.gattserverdisconnected || []).forEach((f) => f()); };

Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: {
    bluetooth: {
      requestDevice: async () => device,
      getDevices: async () => [device],
    },
  },
});

const p = await import('../src/lib/printer.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) { pass++; console.log('  ok  ', m); } else { fail++; console.log('  FAIL', m); } };

console.log('== pairing');
const name = await p.pair();
ok(name === 'Test58', 'pairs and reports the name');
ok(p.status() === 'connected', 'status is connected');

console.log('== the printer drops the link on its own');
drop();
ok(p.status() === 'reconnecting', 'status says reconnecting, not off');
await sleep(700);
ok(p.status() === 'connected', 'it came back without anyone tapping anything');

console.log('== it keeps coming back, every time');
for (let i = 0; i < 3; i++) { drop(); await sleep(700); }
ok(p.status() === 'connected', 'still connected after three drops');

console.log('== printing survives a drop mid-job');
const before = connectCalls;
drop();
await p.printReceipt({
  bill: { billNo: 'X/1', lines: [{ name: 'Pen', qty: 1, price: 1000, amount: 1000, unit: 'piece' }], itemsTotal: 1000, charges: 0, discount: 0, total: 1000, paid: true, paymentMode: 'cash', customer: {}, createdAt: new Date().toISOString() },
  shop: { name: 'S' }, upi: null,
});
ok(connectCalls > before, 'it reopened the link to print');

console.log('== only Forget stops it');
p.forget();
ok(p.status() === 'off', 'status is off after forget');
const callsAfterForget = connectCalls;
drop();
await sleep(900);
ok(connectCalls === callsAfterForget, 'no reconnect attempts after forget');
ok(p.rememberedName() === null, 'the saved printer is gone');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
