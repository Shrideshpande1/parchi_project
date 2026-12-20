import { api } from './api.js';

/**
 * Bills made with no network.
 *
 * Each queued bill carries a clientId the server treats as an idempotency key,
 * so replaying a batch after a half-finished sync creates nothing twice.
 */
const KEY = 'chitti.queue';

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '[]');
  } catch {
    return [];
  }
};

const write = (queue) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(queue));
  } catch {
    /* storage full or blocked */
  }
  listeners.forEach((fn) => fn(queue));
};

const listeners = new Set();
export const subscribeQueue = (fn) => {
  listeners.add(fn);
  fn(read());
  return () => listeners.delete(fn);
};

export const queueSize = () => read().length;
export const queuedBills = () => read();

export function newClientId() {
  const rand =
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `c-${rand}`;
}

/**
 * Stores a bill locally and hands back a receipt-shaped object, so the
 * shopkeeper can print and hand it over before the network returns.
 */
export function enqueueBill(payload, { shop, snapshot = [] }) {
  const clientId = payload.clientId || newClientId();
  const createdAt = new Date().toISOString();
  // `snapshot` keeps the names and prices the receipt needs while the bill is
  // still only on this phone. It never goes to the server -- stripped below --
  // because the server reprices from its own catalogue.
  const queued = { ...payload, clientId, createdAt, shopId: shop?.id || null, snapshot };

  write([...read(), queued]);
  return queued;
}

export function dropFromQueue(clientId) {
  write(read().filter((b) => b.clientId !== clientId));
}

let syncing = false;

/** Pushes every queued bill in one batch. Safe to call repeatedly. */
export async function syncQueue({ onResult } = {}) {
  if (syncing) return { skipped: true };
  const queue = read();
  if (!queue.length) return { synced: 0, failed: 0 };
  if (!navigator.onLine) return { skipped: true };

  syncing = true;
  try {
    const batches = [];
    for (let i = 0; i < queue.length; i += 50) batches.push(queue.slice(i, i + 50));

    let synced = 0;
    let failed = 0;
    const failures = [];

    for (const batch of batches) {
      const res = await api.bills.sync(
        // shopId comes from the token; snapshot is local-only
        batch.map(({ shopId, snapshot, ...bill }) => bill)
      );
      for (const r of res.results) {
        if (r.ok) {
          synced += 1;
          dropFromQueue(r.clientId);
        } else {
          failed += 1;
          failures.push(r);
          // a bill the server will never accept (deleted item, bad data) would
          // block the queue for ever, so drop it and tell the shopkeeper
          if (r.error?.code === 'bad_request') dropFromQueue(r.clientId);
        }
      }
      onResult?.(res);
    }

    return { synced, failed, failures };
  } finally {
    syncing = false;
  }
}

/** Sync whenever the network comes back, and once at startup. */
export function startQueueWatcher(onSync) {
  const run = () =>
    syncQueue()
      .then((r) => {
        if (r?.synced) onSync?.(r);
      })
      .catch(() => {
        /* retried on the next online event */
      });

  window.addEventListener('online', run);
  if (navigator.onLine) setTimeout(run, 1500);
  return () => window.removeEventListener('online', run);
}
