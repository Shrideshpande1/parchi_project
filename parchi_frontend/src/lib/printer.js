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

let device = null;
let characteristic = null;

export const isSupported = () => typeof navigator !== 'undefined' && 'bluetooth' in navigator;

export const connectedName = () => (characteristic ? device?.name || 'Printer' : null);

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

/** Opens the browser's device picker. Must be called from a user gesture. */
export async function pair() {
  if (!isSupported()) {
    throw new Error('Bluetooth printing needs Chrome on Android');
  }
  device = await navigator.bluetooth.requestDevice({
    filters: PRINTER_SERVICES.map((s) => ({ services: [s] })).concat([{ namePrefix: 'Printer' }]),
    optionalServices: PRINTER_SERVICES,
  });
  device.addEventListener('gattserverdisconnected', () => {
    characteristic = null;
  });
  const server = await device.gatt.connect();
  characteristic = await findWritable(server);
  try {
    localStorage.setItem('chitti.printer', device.name || 'Printer');
  } catch {
    /* storage blocked */
  }
  return device.name || 'Printer';
}

export function rememberedName() {
  try {
    return localStorage.getItem('chitti.printer');
  } catch {
    return null;
  }
}

export function forget() {
  try {
    localStorage.removeItem('chitti.printer');
  } catch {
    /* storage blocked */
  }
  try {
    device?.gatt?.disconnect();
  } catch {
    /* already gone */
  }
  device = null;
  characteristic = null;
}

async function ensureConnected() {
  if (characteristic && device?.gatt?.connected) return characteristic;
  if (device) {
    const server = await device.gatt.connect();
    characteristic = await findWritable(server);
    return characteristic;
  }
  // no device in this page session: the picker needs a fresh user gesture
  return pair().then(() => characteristic);
}

async function write(bytes) {
  const ch = await ensureConnected();
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.slice(i, i + CHUNK);
    if (ch.properties.writeWithoutResponse) await ch.writeValueWithoutResponse(slice);
    else await ch.writeValue(slice);
    await sleep(18); // these printers need a breath between packets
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
