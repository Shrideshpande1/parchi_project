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

  // Tapping the same tile twice adds to the quantity instead of making a
  // second line -- but only at the same rate. Two rates for one item are two
  // lines, because that is what the customer is being shown.
  const merged = new Map();
  for (const l of lines) {
    const override = l.price === undefined || l.price === null ? null : Number(l.price);
    const key = `${String(l.itemId)}|${override ?? ''}`;
    const at = merged.get(key);
    if (at) at.qty = roundQty(at.qty + Number(l.qty));
    else
      merged.set(key, {
        itemId: String(l.itemId),
        override,
        qty: roundQty(Number(l.qty)),
        // what the counter had on screen, in case the item has gone
        fallback: {
          name: l.name,
          unit: l.unit,
          price: l.fallbackPrice === undefined ? null : Number(l.fallbackPrice),
        },
      });
  }

  const built = [];
  const warnings = [];
  const wantedPerItem = new Map();

  for (const { itemId, override, qty, fallback } of merged.values()) {
    const item = byId.get(itemId);

    // The sale happened. Nobody keeps a catalogue perfectly in step with a
    // shelf, so a gone item is reported, not refused: the line is kept at the
    // rate the counter charged and the bill saves.
    if (!item) {
      // A name is the one thing a line cannot do without: a receipt that says
      // nothing sold is worse than no line. A missing rate is not a reason to
      // drop it -- it goes on at zero and the shopkeeper can see it there.
      if (!fallback.name) {
        warnings.push({ itemId, name: null, code: 'item_gone_dropped' });
        continue;
      }
      const price = override ?? fallback.price ?? 0;
      built.push({
        itemId,
        name: fallback.name,
        localName: '',
        unit: fallback.unit || 'piece',
        packSize: null,
        price,
        listPrice: price,
        priceChanged: false,
        qty,
        amount: Math.round(price * qty),
      });
      warnings.push({ itemId, name: fallback.name, code: 'item_gone' });
      continue;
    }

    if (!item.isActive) {
      warnings.push({ itemId, name: item.name, code: 'item_inactive' });
    }
    // Counted goods do not sell in halves, but a bill is a record of a sale
    // that already happened. Refusing it over a stray decimal strands the
    // whole bill at the counter, so the quantity is rounded and reported.
    let billedQty = qty;
    if (!isLooseUnit(item.unit) && !Number.isInteger(qty)) {
      billedQty = Math.max(1, Math.round(qty));
      warnings.push({
        itemId,
        name: item.name,
        requested: qty,
        billed: billedQty,
        code: 'qty_rounded',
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
      qty: billedQty,
      // paise are integers: a part-kilo line has to round somewhere
      amount: Math.round(price * billedQty),
    });

    wantedPerItem.set(itemId, roundQty((wantedPerItem.get(itemId) || 0) + billedQty));
  }

  // the shelf is often ahead of the app, so short stock only warns
  for (const [itemId, wanted] of wantedPerItem) {
    const item = byId.get(itemId);
    if (item && item.stock < wanted) {
      warnings.push({
        itemId,
        name: item.name,
        requested: wanted,
        available: item.stock,
        code: 'stock_short',
      });
    }
  }

  // Everything on the bill vanished and nothing could stand in for it: there
  // is no bill left to save, so say so rather than write an empty one.
  if (!built.length) {
    throw ApiError.badRequest('Nothing on this bill could be priced', {
      itemIds: warnings.map((w) => w.itemId),
    });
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
  if (!moves.length) return [];

  // This used to be one findOneAndUpdate per line, awaited in turn. On a
  // ten-line bill that is ten round trips to Atlas, one after another, and
  // over a long link it was most of what "Save Bill" cost. The same work is
  // three round trips now whatever the bill's length: read the lines, apply
  // every change in one bulkWrite, write the history in one insertMany.
  const ids = moves.map((m) => m.itemId);
  const found = await Item.find({ _id: { $in: ids }, shopId })
    .select('_id stock')
    .session(session || null)
    .lean();
  const stockBefore = new Map(found.map((i) => [String(i._id), i.stock]));

  const ops = [];
  const written = [];
  // stock is still moved with $inc, so two tills selling at once cannot lose a
  // change. Only the stockAfter recorded in the history is read-then-written,
  // and that is a log line, not the count the shop runs on.
  const running = new Map();
  for (const m of moves) {
    const key = String(m.itemId);
    if (!stockBefore.has(key)) continue; // the item is gone; its line still bills
    const after = (running.has(key) ? running.get(key) : stockBefore.get(key)) + m.change;
    running.set(key, after);
    ops.push({
      updateOne: {
        filter: { _id: m.itemId, shopId },
        update: { $inc: { stock: m.change } },
      },
    });
    written.push({
      shopId,
      itemId: m.itemId,
      change: m.change,
      stockAfter: after,
      reason,
      billId,
      note,
      by: userId,
      at,
    });
  }

  if (!ops.length) return [];
  await Item.bulkWrite(ops, { ordered: false, ...opts });
  await StockMove.insertMany(written, { ...opts, ordered: true });
  return written;
}

export const isTxnUnsupported = (err) =>
  err instanceof mongoose.mongo.MongoServerError &&
  /Transaction numbers are only allowed|replica set|not supported/i.test(err.message || '');
