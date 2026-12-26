import { z } from 'zod';
import { objectId, paise, pageQuery } from './common.js';
import { PAYMENT_MODES } from '../models/Bill.js';
import { UNITS } from '../models/Item.js';

/**
 * Money on a bill, rounded rather than refused.
 *
 * `paise` elsewhere rejects a fraction, which is right for a catalogue price
 * someone is typing. On a bill it is not: the sale has already happened, and a
 * rate that arrives as 1000.5 because a total was divided by three must not be
 * the reason the whole bill cannot be saved. It rounds to the nearest paisa.
 */
const billPaise = (max = 10000000, message) =>
  z.coerce
    .number()
    .min(0)
    .max(max, message)
    .transform((n) => Math.round(n));

const line = z.object({
  itemId: objectId,
  // Whole numbers for counted goods, up to 3 decimals for kg / gram / litre /
  // ml. The unit lives on the item, so the "whole number" half of that rule is
  // enforced in priceBill, where the item is in hand -- and there it rounds
  // rather than refuses, for the same reason this does.
  qty: z.coerce
    .number()
    .positive('Quantity must be more than zero')
    .max(100000)
    .transform((n) => Math.round(n * 1000) / 1000),
  // Today's rate for this bill only, in paise. Left out, the catalogue price
  // is used. It never rewrites the item.
  price: billPaise(10000000, 'That price is too large').optional(),
  // Read only when the item is no longer in the catalogue -- deleted, or made
  // on a phone whose shop has since been rebuilt. A sale that already happened
  // must not be lost because the catalogue moved on, so the bill falls back to
  // what the counter had on screen.
  // .catch() on purpose: these only help when an item has gone. A long name
  // or an odd unit must never be the reason a real sale cannot be saved, so a
  // value that does not fit is dropped and the bill goes through without it.
  name: z.string().trim().min(1).max(80).optional().catch(undefined),
  unit: z.enum(UNITS).optional().catch(undefined),
  fallbackPrice: billPaise().optional().catch(undefined),
});

const customer = z.object({
  name: z.string().trim().max(80).optional().default(''),
  phone: z.string().trim().max(16).optional().default(''),
});

export const billBody = z.object({
  lines: z.array(line).min(1, 'Add at least one item'),
  customer: customer.optional(),
  charges: billPaise().optional().default(0),
  discount: billPaise().optional().default(0),
  paymentMode: z.enum(PAYMENT_MODES).default('cash'),
  paid: z.boolean().optional(),
  note: z.string().trim().max(160).optional().default(''),
  clientId: z.string().trim().min(6).max(64).optional(),
  // only honoured by /bills/sync, so an offline bill keeps the time it was made
  createdAt: z.coerce.date().optional(),
});

export const createBillSchema = billBody.omit({ createdAt: true });

export const syncBillsSchema = z.object({
  bills: z
    .array(billBody.extend({ clientId: z.string().trim().min(6).max(64) }))
    .min(1)
    .max(50, 'Sync at most 50 bills at a time'),
});

export const previewBillSchema = billBody.pick({
  lines: true,
  charges: true,
  discount: true,
});

export const listBillsQuery = pageQuery.extend({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  q: z.string().trim().max(60).optional(),
  paymentMode: z.enum(PAYMENT_MODES).optional(),
  unpaid: z.enum(['true', 'false']).optional(),
  status: z.enum(['active', 'void', 'all']).optional(),
  createdBy: objectId.optional(),
});

export const voidBillSchema = z.object({
  reason: z.string().trim().max(160).optional().default(''),
});

export const markPaidSchema = z.object({
  paid: z.boolean(),
  paymentMode: z.enum(PAYMENT_MODES).optional(),
});
