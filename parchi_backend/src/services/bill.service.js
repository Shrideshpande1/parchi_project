import mongoose from 'mongoose';
import { Shop, Item, Bill, StockMove, isLooseUnit, roundQty } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { billPeriod, billMonthLabel } from '../utils/time.js';

/**
 * Takes the next bill number for the shop, resetting the counter when the
 * month rolls over: Dec'26/007 -> Jan'27/001.
 * Two findOneAndUpdate calls, each atomic, so two tills billing at the same
 * second cannot take the same number (shopId+billNo is unique as a backstop).
 */
export async function allocateBillNo(shopId, at = new Date(), session = null) {
  const period = billPeriod(at);
  const opts = session ? { session } : {};

  let seq;
  const bumped = await Shop.findOneAndUpdate(
    { _id: shopId, billSeqPeriod: period },
    { $inc: { nextBillSeq: 1 } },
    { new: false, ...opts }
  );

  if (bumped) {
    seq = bumped.nextBillSeq;
  } else {
    const started = await Shop.findOneAndUpdate(
      { _id: shopId, billSeqPeriod: { $ne: period } },
      { $set: { billSeqPeriod: period, nextBillSeq: 2 } },
      { new: false, ...opts }
    );
    if (started) {
      seq = 1;
    } else {
      // another request switched the period first -- take the next one
      const again = await Shop.findOneAndUpdate(
        { _id: shopId, billSeqPeriod: period },
        { $inc: { nextBillSeq: 1 } },
        { new: false, ...opts }
      );
      if (!again) throw ApiError.notFound('Shop not found');
      seq = again.nextBillSeq;
    }
  }

  const prefix = (bumped?.billPrefix ?? '') || '';
  const billNo = `${prefix}${billMonthLabel(at)}/${String(seq).padStart(3, '0')}`;
  return { billNo, billSeq: seq, billPeriod: period };
}

/**
 * Rebuilds every line from the items in the database.
 *
 * The phone still never sends a total: it says which item, how many, and --
 * only when the shopkeeper typed one -- what rate to charge today. Local
 * market rates move daily, so a line may be sold at a price other than the
 * catalogue's. That override applies to this bill alone and never writes back
 * to the item; both numbers are stored on the line so the bill can always say
 * what the shop's rate was.
 */
export async function priceBill({ shopId, lines, charges = 0, discount = 0 }, session = null) {
  const ids = [...new Set(lines.map((l) => String(l.itemId)))];
  const items = await Item.find({ shopId, _id: { $in: ids } })
    .session(session || null)
    .lean();

  const byId = new Map(items.map((i) => [String(i._id), i]));
  const missing = ids.filter((id) => !byId.has(id));
  if (missing.length) {
    throw ApiError.badRequest('Some items are no longer in this shop', { itemIds: missing });
  }

  // Tapping the same tile twice adds to the quantity instead of making a
  // second line -- but only at the same rate. Two rates for one item are two
  // lines, because that is what the customer is being shown.
  const merged = new Map();
  for (const l of lines) {
    const item = byId.get(String(l.itemId));
    if (!item) continue;
    const override = l.price === undefined || l.price === null ? null : Number(l.price);
    const key = `${String(l.itemId)}|${override ?? ''}`;
    const at = merged.get(key);
    if (at) at.qty = roundQty(at.qty + Number(l.qty));
    else merged.set(key, { itemId: String(l.itemId), override, qty: roundQty(Number(l.qty)) });
  }

  const built = [];
  const warnings = [];
  const wantedPerItem = new Map();

  for (const { itemId, override, qty } of merged.values()) {
    const item = byId.get(itemId);
    if (!item.isActive) {
      throw ApiError.badRequest(`"${item.name}" was removed from the shop`, { itemId });
    }
    if (!isLooseUnit(item.unit) && !Number.isInteger(qty)) {
      throw ApiError.badRequest(`"${item.name}" is sold by ${item.unit}, so the quantity must be a whole number`, {
        itemId,
        unit: item.unit,
      });
    }

    const listPrice = item.price;
    const price = override === null ? listPrice : override;
    built.push({
      itemId: item._id,
      name: item.name,
      localName: item.localName || '',
      unit: item.unit,
      packSize: item.packSize ?? null,
      price,
      listPrice,
      priceChanged: price !== listPrice,
      qty,
      // paise are integers: a part-kilo line has to round somewhere
      amount: Math.round(price * qty),
    });

    wantedPerItem.set(itemId, roundQty((wantedPerItem.get(itemId) || 0) + qty));
  }

  // the shelf is often ahead of the app, so short stock only warns
  for (const [itemId, wanted] of wantedPerItem) {
    const item = byId.get(itemId);
    if (item.stock < wanted) {
      warnings.push({
        itemId,
        name: item.name,
        requested: wanted,
        available: item.stock,
        code: 'stock_short',
      });
    }
  }

  const itemsTotal = built.reduce((s, l) => s + l.amount, 0);
  const total = Math.max(0, itemsTotal + Number(charges || 0) - Number(discount || 0));
  if (discount > itemsTotal + Number(charges || 0)) {
    throw ApiError.badRequest('Discount is more than the bill');
  }

  return { lines: built, itemsTotal, charges: Number(charges || 0), discount: Number(discount || 0), total, warnings };
}

/**
 * Creates one bill: prices it, writes it, drops stock, logs stockMoves.
 * Runs inside the caller's transaction when one is available.
 */
export async function createBill({ shop, user, input, session = null, at = new Date() }) {
  const shopId = shop._id;

  if (input.clientId) {
    const existing = await Bill.findOne({ shopId, clientId: input.clientId }).session(session || null);
    if (existing) return { bill: existing, warnings: [], duplicate: true };
  }

  const priced = await priceBill(
    { shopId, lines: input.lines, charges: input.charges, discount: input.discount },
    session
  );

  const { billNo, billSeq, billPeriod: period } = await allocateBillNo(shopId, at, session);

  const [bill] = await Bill.create(
    [
      {
        shopId,
        billNo,
        billSeq,
        billPeriod: period,
        customer: {
          name: input.customer?.name || '',
          phone: input.customer?.phone || '',
        },
        lines: priced.lines,
        itemsTotal: priced.itemsTotal,
        charges: priced.charges,
        discount: priced.discount,
        total: priced.total,
        paymentMode: input.paymentMode || 'cash',
        paid: input.paid ?? input.paymentMode !== 'credit',
        note: input.note || '',
        createdBy: user._id,
        clientId: input.clientId || null,
        createdAt: at,
      },
    ],
    session ? { session } : {}
  );

  await applyStock({
    shopId,
    billId: bill._id,
    userId: user._id,
    at,
    reason: 'sale',
    moves: priced.lines.map((l) => ({ itemId: l.itemId, change: -l.qty })),
    session,
  });

  return { bill, warnings: priced.warnings, duplicate: false };
}

/** Puts the stock back and marks the bill void; bills are never deleted. */
export async function voidBill({ bill, user, reason = '', session = null }) {
  if (bill.status === 'void') throw ApiError.conflict('This bill is already void');

  bill.status = 'void';
  bill.voidedAt = new Date();
  bill.voidedBy = user._id;
  bill.voidReason = reason;
  await bill.save(session ? { session } : {});

  await applyStock({
    shopId: bill.shopId,
    billId: bill._id,
    userId: user._id,
    at: new Date(),
    reason: 'void',
    note: reason,
    moves: bill.lines.map((l) => ({ itemId: l.itemId, change: l.qty })),
    session,
  });

  return bill;
}

/** Applies signed stock changes and writes one stockMoves row per item. */
export async function applyStock({ shopId, moves, reason, billId = null, note = '', userId, at = new Date(), session = null }) {
  const opts = session ? { session } : {};
  const written = [];

  for (const m of moves) {
    const updated = await Item.findOneAndUpdate(
      { _id: m.itemId, shopId },
      { $inc: { stock: m.change } },
      { new: true, ...opts }
    );
    if (!updated) continue;
    written.push({
      shopId,
      itemId: updated._id,
      change: m.change,
      stockAfter: updated.stock,
      reason,
      billId,
      note,
      by: userId,
      at,
    });
  }

  if (written.length) await StockMove.insertMany(written, { ...opts, ordered: true });
  return written;
}

export const isTxnUnsupported = (err) =>
  err instanceof mongoose.mongo.MongoServerError &&
  /Transaction numbers are only allowed|replica set|not supported/i.test(err.message || '');
