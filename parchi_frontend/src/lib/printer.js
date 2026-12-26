import { encodeReceipt } from './escpos.js';

/**
 * Web Bluetooth link to a 58mm ESC/POS printer.
 *
 * Chrome on Android only: iOS has no Web Bluetooth, so iPhone shops fall back
 * to the PDF and WhatsApp buttons. `isSupported()` is what the UI checks
 * before showing the Print button as available.
 */
const PRINTER_SERVICES = [
  '000018f0-0000-1000-8000-00805f9b34fb', // the common Chinese 58mm modules
  '0000ff00-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455', // ISSC / BLE-UART bridges
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
];

const CHUNK = 180; // most of these printers drop writes larger than ~200 bytes

const NAME_KEY = 'chitti.printer';
const ID_KEY = 'chitti.printerId';

/** How long to wait before each reconnect try, in ms; the last value repeats. */
const BACKOFF = [400, 800, 1500, 3000, 5000, 10000];
/** How often to check the link is really still up, in ms. */
const WATCHDOG_MS = 8000;

let device = null;
let characteristic = null;
// true once the shopkeeper has paired and until they tap Forget. While it is
// true the link is this module's problem, not theirs.
let wanted = false;
let attempt = 0;
let retryTimer = null;
let watchdog = null;
let connecting = null;
const listeners = new Set();

export const isSupported = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator;

export const connectedName = () => (characteristic ? device?.name || 'Printer' : null);

/** 'connected' | 'reconnecting' | 'off' -- for the Settings row. */
export function status() {
  if (!wanted) return 'off';
  return characteristic && device?.gatt?.connected ? 'connected' : 'reconnecting';
}

/** Tells the UI when the link comes and goes. Returns an unsubscribe. */
export function onStatusChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const announce = () => {
  const now = status();
  for (const fn of listeners) {
    try {
      fn(now, connectedName());
    } catch {
      /* a listener must never break the link */
    }
  }
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function findWritable(server) {
  const services = await server.getPrimaryServices();
  for (const service of services) {
    const chars = await service.getCharacteristics();
    const writable = chars.find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (writable) return writable;
  }
  throw new Error('That device has no printer channel');
}

const store = (k, v) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* storage blocked */
  }
};
const read = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

/** Opens the GATT link and finds the write channel. */
async function openLink() {
  const server = await device.gatt.connect();
  characteristic = await findWritable(server);
  attempt = 0;
  announce();
  return characteristic;
}

/**
 * Brings the link back on its own.
 *
 * These 58mm modules drop the GATT connection whenever they are idle, and
 * Android drops idle links of its own accord too. That is normal and is not
 * the shopkeeper unpairing: the printer is still on the counter. So every
 * drop is retried, slower each time, for as long as the printer is wanted --
 * only Forget stops it.
 */
function scheduleReconnect() {
  if (!wanted || !device || retryTimer) return;
  const wait = BACKOFF[Math.min(attempt, BACKOFF.length - 1)];
  attempt += 1;
  retryTimer = setTimeout(async () => {
    retryTimer = null;
    if (!wanted || !device) return;
    if (device.gatt?.connected && characteristic) return;
    try {
      await openLink();
    } catch {
      scheduleReconnect();
    }
  }, wait);
}

/**
 * A drop does not always raise an event -- the phone can sleep through one,
 * and some Android builds never fire it. So the link is also checked on a
 * timer while the printer is wanted.
 */
function startWatchdog() {
  if (watchdog) return;
  watchdog = setInterval(() => {
    if (!wanted || !device) return;
    if (!device.gatt?.connected || !characteristic) {
      characteristic = null;
      announce();
      scheduleReconnect();
    }
  }, WATCHDOG_MS);
}

function attach(dev) {
  device = dev;
  dev.addEventListener('gattserverdisconnected', () => {
    characteristic = null;
    announce();
    // the printer went quiet, not away: put it back
    scheduleReconnect();
  });
}

/** Opens the browser's device picker. Must be called from a user gesture. */
export async function pair() {
  if (!isSupported()) {
    throw new Error('Bluetooth printing needs Chrome on Android');
  }
  const picked = await navigator.bluetooth.requestDevice({
    filters: PRINTER_SERVICES.map((s) => ({ services: [s] })).concat([{ namePrefix: 'Printer' }]),
    optionalServices: PRINTER_SERVICES,
  });
  attach(picked);
  wanted = true;
  attempt = 0;
  await openLink();
  store(NAME_KEY, picked.name || 'Printer');
  if (picked.id) store(ID_KEY, picked.id);
  startWatchdog();
  return picked.name || 'Printer';
}

/**
 * Picks the paired printer back up after a reload, with no tap and no picker.
 *
 * getDevices() only returns devices this origin has already been granted, so
 * it cannot be used to find anything the shopkeeper did not choose. Older
 * Chrome does not have it, and there the first print of a session still asks.
 */
export async function restore() {
  if (!isSupported() || device || !read(NAME_KEY)) return null;
  if (typeof navigator.bluetooth.getDevices !== 'function') return null;
  try {
    const known = await navigator.bluetooth.getDevices();
    const id = read(ID_KEY);
    const found = known.find((d) => (id ? d.id === id : d.name === read(NAME_KEY)));
    if (!found) return null;
    attach(found);
    wanted = true;
    attempt = 0;
    startWatchdog();
    announce();
    try {
      await openLink();
    } catch {
      // out of range or still waking up; the watchdog keeps trying
      scheduleReconnect();
    }
    return found.name || 'Printer';
  } catch {
    return null;
  }
}

export function rememberedName() {
  return read(NAME_KEY);
}

/** The only thing that stops the reconnecting. */
export function forget() {
  wanted = false;
  clearTimeout(retryTimer);
  retryTimer = null;
  clearInterval(watchdog);
  watchdog = null;
  attempt = 0;
  store(NAME_KEY, null);
  store(ID_KEY, null);
  try {
    device?.gatt?.disconnect();
  } catch {
    /* already gone */
  }
  device = null;
  characteristic = null;
  announce();
}

async function ensureConnected() {
  if (characteristic && device?.gatt?.connected) return characteristic;

  // one reconnect at a time, however many prints queue up behind it
  if (connecting) return connecting;

  if (!device) await restore();

  if (device) {
    wanted = true;
    startWatchdog();
    connecting = openLink().finally(() => {
      connecting = null;
    });
    return connecting;
  }

  // nothing paired in this page session: the picker needs a fresh user gesture
  return pair().then(() => characteristic);
}

async function sendAll(ch, bytes) {
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.slice(i, i + CHUNK);
    if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(slice);
    else await ch.writeValue(slice);
    await sleep(18); // these printers need a breath between packets
  }
}

async function write(bytes) {
  const ch = await ensureConnected();
  try {
    await sendAll(ch, bytes);
  } catch (err) {
    // The link went down between tapping Print and the last packet. Reopen
    // once and send again rather than making the shopkeeper tap twice.
    if (!wanted || !device) throw err;
    characteristic = null;
    announce();
    const again = await openLink();
    await sendAll(again, bytes);
  }
}

/** Encodes and prints one receipt. Throws with a message the UI can show. */
export async function printReceipt({ bill, shop, upi }) {
  const bytes = await encodeReceipt({ bill, shop, upi });
  await write(bytes);
}

/** Falls back to the browser's print dialog (the @media print block in CSS). */
export function printViaBrowser() {
  window.print();
}
