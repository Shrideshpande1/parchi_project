import { User, Shop } from '../models/index.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function bearer(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
}

/** Puts req.user (document) and req.token (payload) on the request. */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = bearer(req);
  if (!token) throw ApiError.unauthorized();

  const payload = verifyAccessToken(token);
  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('Account not found');
  if (user.status === 'blocked') throw ApiError.forbidden('This account is blocked');
  if ((payload.tv ?? 0) !== user.tokenVersion) throw ApiError.unauthorized('Session ended');

  req.user = user;
  req.token = payload;
  next();
});

export const requireSuperAdmin = (req, _res, next) => {
  if (req.user?.role !== 'superadmin') return next(ApiError.forbidden('Admins only'));
  next();
};

/**
 * Resolves the shop the request is about, in this order:
 *   x-shop-id header -> shopId claim in the access token -> the user's only shop.
 * Sets req.shop and req.shopRole ('owner' | 'staff').
 * A superadmin may act on any shop (support / impersonation).
 */
export const requireShop = asyncHandler(async (req, _res, next) => {
  const user = req.user;
  const headerShop = req.headers['x-shop-id'];
  const shopId =
    (typeof headerShop === 'string' && headerShop) ||
    req.token?.shopId ||
    (user.memberships.length === 1 ? String(user.memberships[0].shopId) : null);

  if (!shopId) {
    throw ApiError.badRequest(
      user.memberships.length ? 'Pick a shop first' : 'Set up your shop first',
      { code: 'no_shop' }
    );
  }

  const membership = user.membershipFor(shopId);
  const isSuper = user.role === 'superadmin';
  if (!membership && !isSuper) throw ApiError.forbidden('You are not in this shop');

  const shop = await Shop.findById(shopId);
  if (!shop) throw ApiError.notFound('Shop not found');
  if (shop.status === 'blocked' && !isSuper) {
    throw ApiError.forbidden('This shop is blocked. Contact support.');
  }

  req.shop = shop;
  req.shopId = shop._id;
  req.shopRole = membership?.role || 'owner'; // superadmin acts as owner
  next();
});

/** requireShopRole('owner') -- superadmin always passes. */
export const requireShopRole = (...roles) => (req, _res, next) => {
  if (req.user?.role === 'superadmin') return next();
  if (!roles.includes(req.shopRole)) {
    return next(ApiError.forbidden('Only the shop owner can do this'));
  }
  next();
};

/** Reports are owner-only unless the owner switched them on for staff. */
export const requireReportAccess = (req, _res, next) => {
  if (req.user?.role === 'superadmin' || req.shopRole === 'owner') return next();
  if (req.shop?.settings?.staffCanViewReports) return next();
  next(ApiError.forbidden('Reports are off for staff in this shop'));
};
