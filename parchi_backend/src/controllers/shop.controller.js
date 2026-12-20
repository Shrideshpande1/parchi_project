import { Shop, User, Category, AppConfig } from '../models/index.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';

/** POST /api/shops -- step 2 of sign-up. */
export const createShop = asyncHandler(async (req, res) => {
  const user = req.user;
  const owned = user.memberships.filter((m) => m.role === 'owner').length;
  if (owned >= 5) throw ApiError.forbidden('You already own the maximum number of shops');

  const shop = await Shop.create({ ...req.valid.body, ownerId: user._id });

  user.memberships.push({ shopId: shop._id, role: 'owner' });
  await user.save();

  // give a brand-new shop the admin's starter categories so Home is not empty
  const config = await AppConfig.load();
  if (config.starterCategories?.length) {
    await Category.insertMany(
      config.starterCategories.map((c, i) => ({
        shopId: shop._id,
        name: c.name,
        imageUrl: c.imageUrl || '',
        sortOrder: c.sortOrder ?? i,
      }))
    );
  }

  res.status(201).json({ shop: shop.toPublic(), myRole: 'owner' });
});

/** GET /api/shops/current */
export const getCurrentShop = asyncHandler(async (req, res) => {
  res.json({ shop: req.shop.toPublic(), myRole: req.shopRole });
});

/** PATCH /api/shops/current */
export const updateCurrentShop = asyncHandler(async (req, res) => {
  const body = req.valid.body;
  const { settings, ...rest } = body;
  Object.assign(req.shop, rest);
  if (settings) Object.assign(req.shop.settings, settings);
  await req.shop.save();
  res.json({ shop: req.shop.toPublic() });
});

/** GET /api/shops/current/staff */
export const listStaff = asyncHandler(async (req, res) => {
  const users = await User.find({ 'memberships.shopId': req.shopId }).sort({ createdAt: 1 });
  res.json({
    staff: users.map((u) => ({
      id: u._id,
      email: u.email,
      name: u.name,
      avatar: u.avatar,
      status: u.status,
      role: u.membershipFor(req.shopId)?.role,
      lastLoginAt: u.lastLoginAt,
    })),
  });
});

/** POST /api/shops/current/staff -- invite by Gmail. */
export const inviteStaff = asyncHandler(async (req, res) => {
  const { email, name, role } = req.valid.body;

  let user = await User.findOne({ email });
  if (!user) {
    // placeholder account; it becomes real the first time they sign in
    user = await User.create({ email, name: name || email.split('@')[0], status: 'invited' });
  }
  if (user.membershipFor(req.shopId)) {
    throw ApiError.conflict('They are already in this shop');
  }
  user.memberships.push({ shopId: req.shopId, role });
  await user.save();

  res.status(201).json({
    staff: { id: user._id, email: user.email, name: user.name, role, status: user.status },
    hint: 'They sign in with Google using this email to join the shop.',
  });
});

/** DELETE /api/shops/current/staff/:userId */
export const removeStaff = asyncHandler(async (req, res) => {
  const { userId } = req.valid.params;
  if (String(req.shop.ownerId) === String(userId)) {
    throw ApiError.badRequest('The shop owner cannot be removed');
  }
  const user = await User.findById(userId);
  if (!user || !user.membershipFor(req.shopId)) throw ApiError.notFound('Not in this shop');

  user.memberships = user.memberships.filter((m) => String(m.shopId) !== String(req.shopId));
  user.tokenVersion += 1; // end their sessions immediately
  await user.save();

  res.json({ ok: true });
});
