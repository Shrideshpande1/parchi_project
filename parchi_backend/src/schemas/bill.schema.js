import { z } from 'zod';
import { objectId, paise, pageQuery } from './common.js';
import { PAYMENT_MODES } from '../models/Bill.js';
import { UNITS } from '../models/Item.js';

const line = z.object({
  itemId: objectId,
  // Whole numbers for counted goods, up to 3 decimals for kg / gram / litre /
  // ml. The unit lives on the item, so the "whole number" half of that rule is
  // enforced in priceBill, where the item is in hand.
  qty: z.coerce
    .number()
    .positive('Quantity must be more than zero')
    .max(100000)
    .refine((n) => Math.abs(n * 1000 - Math.round(n * 1000)) < 1e-6, 'At most 3 decimal places'),
  // Today's rate for this bill only, in paise. Left out, the catalogue price
  // is used. It never rewrites the item.
  price: paise.max(10000000, 'That price is too large').optional(),
  // Read only when the item is no longer in the catalogue -- deleted, or made
  // on a phone whose shop has since been rebuilt. A sale that already happened
  // must not be lost because the catalogue moved on, so the bill falls back to
  // what the counter had on screen.
  name: z.string().trim().min(1).max(80).optional(),
  unit: z.enum(UNITS).optional(),
  fallbackPrice: paise.max(10000000, 'That price is too large').optional(),
});

const customer = z.object({
  name: z.string().trim().max(80).optional().default(''),
  phone: z.string().trim().max(16).optional().default(''),
});

export const billBody = z.object({
  lines: z.array(line).min(1, 'Add at least one item'),
  customer: customer.optional(),
  charges: paise.optional().default(0),
  discount: paise.optional().default(0),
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
