import mongoose from 'mongoose';
import { Bill, Item } from '../models/index.js';
import { rangeFor, dayKey, tzOffsetMs } from '../utils/time.js';
import { env } from '../config/env.js';

const oid = (v) => new mongoose.Types.ObjectId(String(v));

export function resolveRange({ range = 'today', from, to }) {
  if (range === 'custom' && (from || to)) {
    return { from: from || new Date(0), to: to || new Date(), range };
  }
  return { ...rangeFor(range), range };
}

/** Totals, bill count, split by payment mode and a per-day series. */
export async function summary({ shopId, from, to }) {
  const match = { shopId: oid(shopId), status: 'active', createdAt: { $gte: from, $lte: to } };

  const [totals] = await Bill.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        bills: { $sum: 1 },
        itemsTotal: { $sum: '$itemsTotal' },
        charges: { $sum: '$charges' },
        discount: { $sum: '$discount' },
        total: { $sum: '$total' },
        qty: { $sum: { $sum: '$lines.qty' } },
      },
    },
  ]);

  const byMode = await Bill.aggregate([
    { $match: match },
    { $group: { _id: '$paymentMode', bills: { $sum: 1 }, total: { $sum: '$total' } } },
  ]);

  const [unpaid] = await Bill.aggregate([
    { $match: { shopId: oid(shopId), status: 'active', paid: false } },
    { $group: { _id: null, bills: { $sum: 1 }, total: { $sum: '$total' } } },
  ]);

  // bucket by the shop's local day, not UTC
  const offset = tzOffsetMs(from, env.timezone);
  const series = await Bill.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: { $add: ['$createdAt', offset] },
            timezone: 'UTC',
          },
        },
        bills: { $sum: 1 },
        total: { $sum: '$total' },
      },
    },
    { $sort: { _id: 1 } },
    { $project: { _id: 0, day: '$_id', bills: 1, total: 1 } },
  ]);

  const base = { bills: 0, itemsTotal: 0, charges: 0, discount: 0, total: 0, qty: 0 };
  const sums = { ...base, ...(totals || {}) };
  delete sums._id;

  return {
    from,
    to,
    ...sums,
    averageBill: sums.bills ? Math.round(sums.total / sums.bills) : 0,
    byPaymentMode: Object.fromEntries(
      byMode.map((m) => [m._id, { bills: m.bills, total: m.total }])
    ),
    udhaar: { bills: unpaid?.bills || 0, total: unpaid?.total || 0 },
    series,
    today: dayKey(new Date()),
  };
}

/** Best sellers inside the range, by quantity or by money. */
export async function topItems({ shopId, from, to, limit = 8, by = 'qty' }) {
  const order = {
    amount: { amount: -1 },
    // what was billed most recently, for the quick-add strip: the thing just
    // sold is the thing most likely to be sold again in the next minute
    recent: { lastSold: -1 },
    qty: { qty: -1 },
  }[by] || { qty: -1 };

  const rows = await Bill.aggregate([
    { $match: { shopId: oid(shopId), status: 'active', createdAt: { $gte: from, $lte: to } } },
    { $unwind: '$lines' },
    {
      $group: {
        _id: '$lines.itemId',
        name: { $last: '$lines.name' },
        qty: { $sum: '$lines.qty' },
        amount: { $sum: '$lines.amount' },
        bills: { $sum: 1 },
        lastSold: { $max: '$createdAt' },
      },
    },
    { $sort: order },
    { $limit: limit },
  ]);

  const items = await Item.find({ shopId, _id: { $in: rows.map((r) => r._id) } })
    .select('imageUrl unit packSize price stock isActive')
    .lean();
  const meta = new Map(items.map((i) => [String(i._id), i]));

  return rows.map((r) => {
    const m = meta.get(String(r._id)) || {};
    return {
      itemId: r._id,
      name: r.name,
      qty: r.qty,
      amount: r.amount,
      bills: r.bills,
      lastSold: r.lastSold || null,
      imageUrl: m.imageUrl || '',
      unit: m.unit || 'piece',
      price: m.price ?? null,
      stock: m.stock ?? null,
      isActive: m.isActive ?? false,
    };
  });
}

/** Items at or below their low-stock level, worst first. */
export async function lowStock({ shopId, limit = 50 }) {
  return Item.aggregate([
    { $match: { shopId: oid(shopId), isActive: true } },
    { $match: { $expr: { $lte: ['$stock', '$lowStockAt'] } } },
    { $sort: { stock: 1 } },
    { $limit: limit },
    {
      $project: {
        _id: 0, itemId: '$_id', name: 1, imageUrl: 1, stock: 1,
        lowStockAt: 1, unit: 1, price: 1, categoryId: 1,
      },
    },
  ]);
}
