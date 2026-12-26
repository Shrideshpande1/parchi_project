import { useMemo } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useShallow } from 'zustand/react/shallow';
import { api } from '../lib/api.js';

/**
 * The bill being built at the counter.
 *
 * Totals here are only for the live display. The server reprices every line
 * from the catalogue when the bill is saved, so what prints is never a number
 * this phone made up.
 */
/** Quantities are kept to 3 decimals, so half a kilo is exact. */
export const roundQty = (n) => Math.round(Number(n) * 1000) / 1000;

const emptyBill = () => ({
  // itemId -> { itemId, name, localName, price, listPrice, unit, packSize,
  //             imageUrl, qty, stock }
  // price is what this bill charges; listPrice is the shop's saved rate. One
  // line per item: a tile tapped twice adds quantity, and a rate typed for it
  // applies to the whole line.
  lines: {},
  customer: { name: '', phone: '' },
  charges: 0,
  discount: 0,
  paymentMode: 'cash',
  note: '',
  // The saved bill this one is being written to replace, if any:
  // { id, billNo }. A bill is a financial record and is never rewritten in
  // place, so editing one means writing a fresh bill and voiding the old.
  replacing: null,
  startedAt: Date.now(),
});

export const useBillStore = create(
  persist(
    (set, get) => ({
      ...emptyBill(),
      held: [], // bills parked while another customer is served

      /** Tapping the same tile again adds 1 instead of a second line. */
      addItem: (item, qty = 1) =>
        set((s) => {
          const id = String(item.id);
          const line = s.lines[id];
          return {
            lines: {
              ...s.lines,
              [id]: line
                ? { ...line, qty: roundQty(line.qty + qty) }
                : {
                    itemId: id,
                    name: item.name,
                    localName: item.localName || '',
                    price: item.price,
                    listPrice: item.price,
                    unit: item.unit,
                    packSize: item.packSize ?? null,
                    imageUrl: item.imageUrl || '',
                    stock: item.stock,
                    qty,
                  },
            },
          };
        }),

      setQty: (itemId, qty) =>
        set((s) => {
          const id = String(itemId);
          if (!s.lines[id]) return s;
          if (qty <= 0) {
            const { [id]: _gone, ...rest } = s.lines;
            return { lines: rest };
          }
          return { lines: { ...s.lines, [id]: { ...s.lines[id], qty: roundQty(qty) } } };
        }),

      /**
       * Today's rate for this line. Local market prices move daily, so this
       * is the common case, not an exception. It changes this bill only --
       * the item in the shop's catalogue is never touched.
       */
      setPrice: (itemId, price) =>
        set((s) => {
          const id = String(itemId);
          const line = s.lines[id];
          if (!line) return s;
          const next = Math.max(0, Math.round(Number(price) || 0));
          return { lines: { ...s.lines, [id]: { ...line, price: next } } };
        }),

      /** Back to the shop's saved rate. */
      resetPrice: (itemId) => get().setPrice(itemId, get().lines[String(itemId)]?.listPrice ?? 0),

      bump: (itemId, delta) => {
        const line = get().lines[String(itemId)];
        if (line) get().setQty(itemId, roundQty(line.qty + delta));
      },

      removeItem: (itemId) => get().setQty(itemId, 0),

      /** The catalogue name changed under us -- keep the open bill in step. */
      renameLine: (itemId, name) =>
        set((s) => {
          const line = s.lines[String(itemId)];
          if (!line) return s;
          return { lines: { ...s.lines, [String(itemId)]: { ...line, name } } };
        }),

      setCustomer: (customer) => set((s) => ({ customer: { ...s.customer, ...customer } })),
      setCharges: (charges) => set({ charges: Math.max(0, Number(charges) || 0) }),
      setDiscount: (discount) => set({ discount: Math.max(0, Number(discount) || 0) }),
      setPaymentMode: (paymentMode) => set({ paymentMode }),
      setNote: (note) => set({ note }),

      clear: () => set(emptyBill()),

      /** Park the half-made bill when a second customer walks in. */
      hold: () => {
        const s = get();
        if (!Object.keys(s.lines).length) return;
        set({
          held: [
            ...s.held,
            {
              id: `hold-${Date.now()}`,
              at: Date.now(),
              lines: s.lines,
              customer: s.customer,
              charges: s.charges,
              discount: s.discount,
              paymentMode: s.paymentMode,
              note: s.note,
            },
          ],
          ...emptyBill(),
        });
      },

      resume: (holdId) =>
        set((s) => {
          const held = s.held.find((h) => h.id === holdId);
          if (!held) return s;
          return {
            ...emptyBill(),
            lines: held.lines,
            customer: held.customer,
            charges: held.charges,
            discount: held.discount,
            paymentMode: held.paymentMode,
            note: held.note,
            held: s.held.filter((h) => h.id !== holdId),
          };
        }),

      dropHold: (holdId) => set((s) => ({ held: s.held.filter((h) => h.id !== holdId) })),

      /** Prefill from a past bill (Repeat last bill). */
      loadFrom: ({ lines = [], customer }, catalogue = []) => {
        const byId = new Map(catalogue.map((i) => [String(i.id), i]));
        const next = {};
        for (const l of lines) {
          const item = byId.get(String(l.itemId));
          if (!item) continue;
          next[String(l.itemId)] = {
            itemId: String(l.itemId),
            name: item.name,
            localName: item.localName || '',
            price: item.price,
            listPrice: item.price,
            unit: item.unit,
            packSize: item.packSize ?? null,
            imageUrl: item.imageUrl || '',
            stock: item.stock,
            qty: l.qty,
          };
        }
        set({ ...emptyBill(), lines: next, customer: { name: '', phone: '', ...(customer || {}) } });
      },

      /**
       * Opens a saved bill for editing.
       *
       * Unlike loadFrom, nothing is dropped and nothing is repriced: this has
       * to come back exactly as it was billed, today's rates included, or the
       * "edit" would quietly change the amounts. The catalogue is consulted
       * only for things the bill does not carry -- stock and the picture --
       * and for the shop's current rate, so the line still knows when it is
       * being charged at something other than the shelf price.
       */
      editBill: (bill, catalogue = []) => {
        const byId = new Map(catalogue.map((i) => [String(i.id), i]));
        const next = {};
        for (const l of bill.lines || []) {
          const id = String(l.itemId);
          const item = byId.get(id);
          next[id] = {
            itemId: id,
            name: l.name || item?.name || '',
            localName: l.localName || item?.localName || '',
            price: l.price,
            listPrice: item ? item.price : (l.listPrice ?? l.price),
            unit: l.unit || item?.unit || 'piece',
            packSize: l.packSize ?? item?.packSize ?? null,
            imageUrl: item?.imageUrl || '',
            stock: item?.stock,
            qty: l.qty,
          };
        }
        set({
          ...emptyBill(),
          lines: next,
          customer: { name: '', phone: '', ...(bill.customer || {}) },
          charges: bill.charges || 0,
          discount: bill.discount || 0,
          paymentMode: bill.paymentMode || 'cash',
          note: bill.note || '',
          replacing: { id: bill.id, billNo: bill.billNo },
        });
      },

      /** The body POST /bills expects. */
      toPayload: () => {
        const s = get();
        return {
          lines: Object.values(s.lines).map(payloadLine),
          customer: s.customer,
          charges: s.charges,
          discount: s.discount,
          paymentMode: s.paymentMode,
          paid: s.paymentMode !== 'credit',
          note: s.note,
        };
      },
    }),
    {
      name: 'chitti.bill',
      storage: createJSONStorage(() => localStorage),
      // a bill survives a reload or a crash mid-sale
      partialize: (s) => ({
        lines: s.lines,
        customer: s.customer,
        charges: s.charges,
        discount: s.discount,
        paymentMode: s.paymentMode,
        note: s.note,
        held: s.held,
        // survives a reload mid-edit, or the replaced bill would never be voided
        replacing: s.replacing,
        startedAt: s.startedAt,
      }),
    }
  )
);

/**
 * What one line looks like on the wire. The rate is sent only when it differs
 * from the catalogue, so an ordinary bill carries no override at all -- which
 * also means staff who may not change prices are never refused for a bill
 * they did not alter.
 */
function payloadLine(l) {
  const line = { itemId: l.itemId, qty: l.qty };
  if (l.listPrice !== undefined && l.price !== l.listPrice) line.price = l.price;
  // Only read by the server when the item has gone from the catalogue. The
  // normal path still reprices from the catalogue, so these change nothing
  // for a line whose item is still there.
  if (l.name) line.name = l.name;
  if (l.unit) line.unit = l.unit;
  if (typeof l.price === 'number') line.fallbackPrice = l.price;
  return line;
}

/* ---- selectors ----
 * Anything that returns a fresh array or object must go through useShallow:
 * zustand compares with Object.is, so a plain `Object.values(...)` selector
 * would look changed on every render and spin the component for ever.
 */

export const selectItemsTotal = (s) =>
  Object.values(s.lines).reduce((sum, l) => sum + Math.round(l.price * l.qty), 0);
export const selectCount = (s) =>
  roundQty(Object.values(s.lines).reduce((sum, l) => sum + l.qty, 0));
/** How many lines carry a rate typed for today. */
export const selectRepricedCount = (s) =>
  Object.values(s.lines).filter((l) => l.listPrice !== undefined && l.price !== l.listPrice).length;
export const selectTotal = (s) =>
  Math.max(0, selectItemsTotal(s) + (s.charges || 0) - (s.discount || 0));
export const selectQtyOf = (itemId) => (s) => s.lines[String(itemId)]?.qty || 0;

/** The bill's lines as an array, in insertion order. */
export const useBillLines = () =>
  useBillStore(useShallow((s) => Object.values(s.lines)));

/**
 * Lines whose quantity is more than the stock the catalogue last reported.
 *
 * The selector returns the store's own line objects, never freshly built
 * ones. useShallow compares an array one level deep with Object.is, so a
 * selector that maps to new objects can never match its previous result --
 * the snapshot changes on every read and React spins until it throws
 * "Maximum update depth exceeded". Shape the data in useMemo, outside the
 * store subscription, where a new object costs nothing.
 */
const selectShortLines = (s) =>
  Object.values(s.lines).filter((l) => typeof l.stock === 'number' && l.qty > l.stock);

export const useStockWarnings = () => {
  const short = useBillStore(useShallow(selectShortLines));
  return useMemo(
    () =>
      short.map((l) => ({
        itemId: l.itemId,
        name: l.name,
        requested: l.qty,
        available: l.stock,
      })),
    [short]
  );
};

export const useHeldBills = () => useBillStore(useShallow((s) => s.held));

/** Prices the current bill on the server without saving it. */
export async function previewCurrentBill() {
  const s = useBillStore.getState();
  const lines = Object.values(s.lines).map(payloadLine);
  if (!lines.length) return null;
  return api.bills.preview({ lines, charges: s.charges, discount: s.discount });
}
