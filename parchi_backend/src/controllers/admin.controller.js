import mongoose from 'mongoose';
import { User, Shop, Bill, Item, AppConfig } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { pageParams, pageMeta, escapeRe } from '../utils/paginate.js';
import { rangeFor } from '../utils/time.js';
import { _issueTokens } from './auth.controller.js';

/** GET /api/admin/stats */
export const stats = asyncHandler(async (_req, res) => {
  const todayFrom = rangeFor('today').from;
  const weekFrom = rangeFor('week').from;

  const [shops, blocked, users, newUsers, items, todayBills, activeShops] = await Promise.all([
    Shop.countDocuments({}),
    Shop.countDocuments({ status: 'blocked' }),
    User.countDocuments({ status: { $ne: 'invited' } }),
    User.countDocuments({ createdAt: { $gte: weekFrom } }),
    Item.countDocuments({ isActive: true }),
    Bill.aggregate([
      { $match: { status: 'active', createdAt: { $gte: todayFrom } } },
      { $group: { _id: null, bills: { $sum: 1 }, total: { $sum: '$total' } } },
    ]),
    Bill.distinct('shopId', { createdAt: { $gte: weekFrom } }),
  ]);

  res.json({
    shops: { total: shops, active: shops - blocked, blocked },
    users: { total: users, newThisWeek: newUsers },
    items,
    today: { bills: todayBills[0]?.bills || 0, total: todayBills[0]?.total || 0 },
    activeShopsThisWeek: activeShops.length,
  });
});

/** GET /api/admin/shops */
export const listShops = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const { page, limit, skip } = pageParams(q, { limit: 25 });

  const filter = {};
  if (q.status && q.status !== 'all') filter.status = q.status;
  if (q.q) {
    const re = new RegExp(escapeRe(q.q), 'i');
    filter.$or = [{ name: re }, { phone: re }, { upiId: re }];
  }

  const [shops, total] = await Promise.all([
    Shop.find(filter)
      .sort(q.sort === 'name' ? { name: 1 } : { createdAt: -1 })
      .skip(skip).limit(limit)
      .populate('ownerId', 'name email avatar'),
    Shop.countDocuments(filter),
  ]);

  const ids = shops.map((s) => s._id);
  const counts = await Bill.aggregate([
    { $match: { shopId: { $in: ids }, status: 'active' } },
    { $group: { _id: '$shopId', bills: { $sum: 1 }, total: { $sum: '$total' }, last: { $max: '$createdAt' } } },
  ]);
  const byShop = new Map(counts.map((c) => [String(c._id), c]));

  res.json({
    shops: shops.map((s) => {
      const c = byShop.get(String(s._id));
      return {
        ...s.toPublic(),
        owner: s.ownerId ? { id: s.ownerId._id, name: s.ownerId.name, email: s.ownerId.email } : null,
        bills: c?.bills || 0,
        revenue: c?.total || 0,
        lastBillAt: c?.last || null,
      };
    }),
    ...pageMeta(total, { page, limit }),
  });
});

/** GET /api/admin/shops/:id */
export const getShop = asyncHandler(async (req, res) => {
  const shop = await Shop.findById(req.valid.params.id).populate('ownerId', 'name email avatar');
  if (!shop) throw ApiError.notFound('Shop not found');

  const [staff, items, bills] = await Promise.all([
    User.find({ 'memberships.shopId': shop._id }).select('name email status memberships'),
    Item.countDocuments({ shopId: shop._id, isActive: true }),
    Bill.aggregate([
      { $match: { shopId: new mongoose.Types.ObjectId(String(shop._id)), status: 'active' } },
      { $group: { _id: null, bills: { $sum: 1 }, total: { $sum: '$total' } } },
    ]),
  ]);

  res.json({
    shop: shop.toPublic(),
    owner: shop.ownerId ? { id: shop.ownerId._id, name: shop.ownerId.name, email: shop.ownerId.email } : null,
    staff: staff.map((u) => ({
      id: u._id, name: u.name, email: u.email, status: u.status,
      role: u.membershipFor(shop._id)?.role,
    })),
    items,
    totals: { bills: bills[0]?.bills || 0, revenue: bills[0]?.total || 0 },
  });
});

/** PATCH /api/admin/shops/:id -- block / unblock. */
export const updateShop = asyncHandler(async (req, res) => {
  const { status, reason } = req.valid.body;
  const shop = await Shop.findByIdAndUpdate(
    req.valid.params.id,
    { $set: { status, blockedReason: status === 'blocked' ? reason : '' } },
    { new: true }
  );
  if (!shop) throw ApiError.notFound('Shop not found');
  res.json({ shop: shop.toPublic() });
});

/** GET /api/admin/users */
export const listUsers = asyncHandler(async (req, res) => {
  const q = req.valid.query;
  const { page, limit, skip } = pageParams(q, { limit: 25 });

  const filter = {};
  if (q.status && q.status !== 'all') filter.status = q.status;
  if (q.role && q.role !== 'all') filter.role = q.role;
  if (q.q) {
    const re = new RegExp(escapeRe(q.q), 'i');
    filter.$or = [{ name: re }, { email: re }];
  }

  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  res.json({ users: users.map((u) => u.toPublic()), ...pageMeta(total, { page, limit }) });
});

/** PATCH /api/admin/users/:id */
export const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.valid.params;
  if (String(id) === String(req.user._id)) {
    throw ApiError.badRequest('You cannot change your own role or status');
  }
  const user = await User.findById(id);
  if (!user) throw ApiError.notFound('User not found');

  const { role, status } = req.valid.body;
  if (role) user.role = role;
  if (status) user.status = status;
  if (status === 'blocked' || role) user.tokenVersion += 1;
  await user.save();

  res.json({ user: user.toPublic() });
});

/** POST /api/admin/impersonate/:shopId -- read/write access for support. */
export const impersonate = asyncHandler(async (req, res) => {
  const { shopId } = req.valid.params;
  const shop = await Shop.findById(shopId);
  if (!shop) throw ApiError.notFound('Shop not found');

  const tokens = _issueTokens(req.user, res, { shopId });
  res.json({
    ...tokens,
    shop: shop.toPublic(),
    impersonating: true,
    note: 'Actions taken with this token are recorded against your admin account.',
  });
});

/** GET /api/admin/settings */
export const getSettings = asyncHandler(async (_req, res) => {
  res.json({ settings: await AppConfig.load() });
});

/** PATCH /api/admin/settings */
export const updateSettings = asyncHandler(async (req, res) => {
  const config = await AppConfig.load();
  const { announcement, ...rest } = req.valid.body;
  Object.assign(config, rest);
  if (announcement) Object.assign(config.announcement, announcement);
  await config.save();
  res.json({ settings: config });
});
