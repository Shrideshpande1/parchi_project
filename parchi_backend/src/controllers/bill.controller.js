import { Bill, Item } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { pageParams, pageMeta, escapeRe } from '../utils/paginate.js';
import { withTransaction } from '../config/db.js';
import { createBill, voidBill, priceBill } from '../services/bill.service.js';
import { upiPayload } from '../services/upi.service.js';
import { rangeFor } from '../utils/time.js';

/** Everything the receipt screen needs in one object. */
function receipt(bill, shop) {
  return {
    bill: bill.toPublic(),
    shop: {
      name: shop.name,
      address: shop.address,
      phone: shop.phone,
      logoUrl: shop.logoUrl,
      upiId: shop.upiId,
      billFooter: shop.billFooter,
    },
    upi: upiPayload({
      upiId: shop.upiId,
      shopName: shop.name,
      totalPaise: bill.total,
      billNo: bill.billNo,
    }),
  };
}

/**
 * A hand-typed rate is the owner's call. Staff may only use it when the owner
 * has turned it on; otherwise the line is refused rather than quietly billed
 * at the catalogue price, so nobody is surprised by the printed total.
 */
function assertMayPrice(req, lines = []) {
  const hasOverride = lines.some((l) => l.price !== undefined && l.price !== null);
  if (!hasOverride) return;
  const isOwner = req.shopRole === 'owner' || req.user?.role === 'superadmin';
  if (isOwner) return;
  if (req.shop?.settings?.staffCanChangePrice) return;
  throw ApiError.forbidden('Only the owner can change a price on a bill');
}

/** POST /api/bills/preview -- live totals while the bill is being built. */
export const previewBill = asyncHandler(async (req, res) => {
  assertMayPrice(req, req.valid.body.lines);
  const priced = await priceBill({ shopId: req.shopId, ...req.valid.body });
  res.json(priced);
});

/** POST /api/bills */
export const create = asyncHandler(async (req, res) => {
  assertMayPrice(req, req.valid.body.lines);
  const out = await withTransaction((session) =>
    createBill({ shop: req.shop, user: req.user, input: req.valid.body, session })
  );

  res.status(out.duplicate ? 200 : 201).json({
    ...receipt(out.bill, req.shop),
    warnings: out.warnings,
    duplicate: out.duplicate,
  });
});

/**
 * POST /api/bills/sync -- offline batch. Every bill carries a clientId, so
 * replaying the same batch creates nothing twice.
 */
export const sync = asyncHandler(async (req, res) => {
  const results = [];
  for (const input of req.valid.body.bills) {
    try {
      assertMayPrice(req, input.lines);
      const out = await withTransaction((session) =>
        createBill({
          shop: req.shop,
          user: req.user,
          input,
          session,
          at: input.createdAt || new Date(),
        })
      );
      results.push({
        clientId: input.clientId,
        ok: true,
        duplicate: out.duplicate,
        billId: out.bill._id,
        billNo: out.bill.billNo,
        total: out.bill.total,
        warnings: out.warnings,
      });
    } catch (err) {
      results.push({
        clientId: input.clientId,
        ok: false,
        error: { code: err.code || 'sync_failed', message: err.message },
      });
    }
  }
  res.json({
    results,
    synced: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
  });
});

/** GET /api/bills */
export const list = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const { page, limit, skip } = pageParams(q, { limit: 25 });

  const filter = { shopId: req.shopId };
  if (q.status !== 'all') filter.status = q.status || 'active';
  if (q.paymentMode) filter.paymentMode = q.paymentMode;
  if (q.unpaid === 'true') filter.paid = false;
  if (q.createdBy) filter.createdBy = q.createdBy;
  if (q.from || q.to) {
    filter.createdAt = { ...(q.from ? { $gte: q.from } : {}), ...(q.to ? { $lte: q.to } : {}) };
  }
  if (q.q) {
    const re = new RegExp(escapeRe(q.q), 'i');
    filter.$or = [{ billNo: re }, { 'customer.name': re }, { 'customer.phone': re }];
  }

  const [bills, total, todayTotals] = await Promise.all([
    Bill.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit)
      .populate('createdBy', 'name avatar'),
    Bill.countDocuments(filter),
    Bill.aggregate([
      {
        $match: {
          shopId: req.shopId,
          status: 'active',
          createdAt: { $gte: rangeFor('today').from },
        },
      },
      { $group: { _id: null, bills: { $sum: 1 }, total: { $sum: '$total' } } },
    ]),
  ]);

  res.json({
    bills: bills.map((b) => ({
      ...b.toPublic(),
      createdBy: b.createdBy ? { id: b.createdBy._id, name: b.createdBy.name } : null,
      itemCount: b.lines.length,
    })),
    today: { bills: todayTotals[0]?.bills || 0, total: todayTotals[0]?.total || 0 },
    ...pageMeta(total, { page, limit }),
  });
});

/** GET /api/bills/:id */
export const getOne = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!bill) throw ApiError.notFound('Bill not found');
  res.json(receipt(bill, req.shop));
});

/** POST /api/bills/:id/void -- owner only; puts the stock back. */
export const voidOne = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!bill) throw ApiError.notFound('Bill not found');

  await withTransaction((session) =>
    voidBill({ bill, user: req.user, reason: req.valid.body.reason, session })
  );

  res.json({ bill: bill.toPublic() });
});

/** POST /api/bills/:id/paid -- settle an udhaar bill. */
export const markPaid = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!bill) throw ApiError.notFound('Bill not found');
  if (bill.status === 'void') throw ApiError.conflict('This bill is void');

  bill.paid = req.valid.body.paid;
  if (req.valid.body.paymentMode) bill.paymentMode = req.valid.body.paymentMode;
  await bill.save();

  res.json({ bill: bill.toPublic() });
});

/**
 * GET /api/bills/:id/repeat -- the lines of a past bill, repriced at today's
 * prices, ready to drop into a new bill.
 */
export const repeat = asyncHandler(async (req, res) => {
  const bill = await Bill.findOne({ _id: req.valid.params.id, shopId: req.shopId });
  if (!bill) throw ApiError.notFound('Bill not found');

  const items = await Item.find({
    shopId: req.shopId,
    _id: { $in: bill.lines.map((l) => l.itemId) },
    isActive: true,
  }).lean();
  const live = new Map(items.map((i) => [String(i._id), i]));

  res.json({
    customer: bill.customer,
    lines: bill.lines
      .filter((l) => live.has(String(l.itemId)))
      .map((l) => ({ itemId: l.itemId, qty: l.qty })),
    dropped: bill.lines
      .filter((l) => !live.has(String(l.itemId)))
      .map((l) => ({ itemId: l.itemId, name: l.name })),
  });
});
