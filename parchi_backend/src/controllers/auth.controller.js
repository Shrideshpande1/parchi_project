import { User, Shop, AppConfig } from '../models/index.js';
import { env, REFRESH_COOKIE } from '../config/env.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { signAccessToken, signRefreshToken, verifyRefreshToken, ttlMs } from '../utils/jwt.js';
import { verifyGoogleIdToken } from '../services/google.service.js';

function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    domain: env.cookieDomain,
    path: '/api/auth',
    maxAge: ttlMs(env.refreshTtl),
  };
}

function activeShopId(user) {
  return user.memberships.length === 1 ? String(user.memberships[0].shopId) : null;
}

function issueTokens(user, res, { shopId } = {}) {
  const shop = shopId ?? activeShopId(user);
  const access = signAccessToken({
    sub: String(user._id),
    role: user.role,
    tv: user.tokenVersion,
    ...(shop ? { shopId: String(shop) } : {}),
  });
  const refresh = signRefreshToken({ sub: String(user._id), tv: user.tokenVersion });
  res.cookie(REFRESH_COOKIE, refresh, cookieOptions());
  return { accessToken: access, expiresIn: Math.floor(ttlMs(env.accessTtl) / 1000) };
}

async function shopsFor(user) {
  if (!user.memberships.length) return [];
  const shops = await Shop.find({ _id: { $in: user.memberships.map((m) => m.shopId) } });
  const roles = new Map(user.memberships.map((m) => [String(m.shopId), m.role]));
  return shops.map((s) => ({ ...s.toPublic(), myRole: roles.get(String(s._id)) }));
}

/** The body every successful sign-in returns. */
async function sessionResponse(user, res, extra = {}) {
  const tokens = issueTokens(user, res);
  const shops = await shopsFor(user);
  return {
    ...tokens,
    user: user.toPublic(),
    shops,
    // the client routes on this: no shop -> /setup, else -> /
    next: user.role === 'superadmin' && !shops.length ? 'admin' : shops.length ? 'home' : 'setup',
    ...extra,
  };
}

/** POST /api/auth/register -- email + password sign-up. */
export const register = asyncHandler(async (req, res) => {
  const { email, password, name, locale } = req.valid.body;
  const isSuperAdmin = env.superAdminEmails.includes(email);

  const existing = await User.findOne({ email }).select('+passwordHash');

  let user = existing;
  if (user) {
    // An account that already has a way to sign in is never re-claimed here.
    if (user.passwordHash || user.googleId) {
      throw ApiError.conflict('That email already has an account. Sign in instead.');
    }
    // What is left is a staff member the owner invited by email and who has
    // not signed in yet: this is them accepting the invite.
    if (user.status === 'blocked') throw ApiError.forbidden('This account is blocked');
    user.name = name || user.name;
    user.status = 'active';
  } else {
    const config = await AppConfig.load();
    if (!config.signupsOpen && !isSuperAdmin) {
      throw ApiError.forbidden('New sign-ups are paused right now');
    }
    user = new User({ email, name, role: isSuperAdmin ? 'superadmin' : 'user' });
  }

  // the env var is the only way to become superadmin
  if (isSuperAdmin && user.role !== 'superadmin') user.role = 'superadmin';
  await user.setPassword(password);
  if (locale) user.locale = locale;
  user.lastLoginAt = new Date();
  await user.save();

  res.status(201).json(await sessionResponse(user, res));
});

/** POST /api/auth/login -- email + password sign-in. */
export const login = asyncHandler(async (req, res) => {
  const { email, password, locale } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash');

  // One message for a missing account and a wrong password alike, so this
  // endpoint cannot be used to find out which emails are registered.
  const wrong = () => ApiError.unauthorized('Email or password is wrong');
  if (!user) throw wrong();
  if (!(await user.checkPassword(password))) throw wrong();
  if (user.status === 'blocked') throw ApiError.forbidden('This account is blocked');

  if (locale) user.locale = locale;
  user.status = user.status === 'invited' ? 'active' : user.status;
  user.lastLoginAt = new Date();
  await user.save();

  res.json(await sessionResponse(user, res));
});

/** POST /api/auth/password -- set or change the signed-in user's password. */
export const setPassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!user) throw ApiError.unauthorized('Sign in again');

  // Changing an existing password needs the old one. Setting the first one on
  // a Google account does not -- the live session already proves who they are.
  if (user.passwordHash) {
    if (!currentPassword) throw ApiError.badRequest('Enter your current password');
    if (!(await user.checkPassword(currentPassword))) {
      throw ApiError.unauthorized('Current password is wrong');
    }
  }

  await user.setPassword(newPassword);
  await user.save();
  res.json({ ok: true, user: user.toPublic() });
});

/** POST /api/auth/google */
export const googleLogin = asyncHandler(async (req, res) => {
  const { idToken, locale } = req.valid.body;
  const profile = await verifyGoogleIdToken(idToken);

  const isSuperAdmin = env.superAdminEmails.includes(profile.email);

  let user = await User.findOne({
    $or: [{ googleId: profile.googleId }, { email: profile.email }],
  });

  if (!user) {
    const config = await AppConfig.load();
    if (!config.signupsOpen && !isSuperAdmin) {
      throw ApiError.forbidden('New sign-ups are paused right now');
    }
    user = new User({ ...profile, role: isSuperAdmin ? 'superadmin' : 'user' });
  } else {
    user.googleId = user.googleId || profile.googleId;
    user.name = user.name || profile.name;
    user.avatar = profile.avatar || user.avatar;
    if (user.status === 'invited') user.status = 'active';
    // the env var is the only way to become superadmin
    if (isSuperAdmin && user.role !== 'superadmin') user.role = 'superadmin';
  }

  if (user.status === 'blocked') throw ApiError.forbidden('This account is blocked');
  if (locale) user.locale = locale;
  user.lastLoginAt = new Date();
  await user.save();

  res.json(await sessionResponse(user, res));
});

/** POST /api/auth/refresh */
export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) throw ApiError.unauthorized('Sign in again');

  const payload = verifyRefreshToken(token);
  const user = await User.findById(payload.sub);
  if (!user || user.status === 'blocked') throw ApiError.unauthorized('Sign in again');
  if ((payload.tv ?? 0) !== user.tokenVersion) throw ApiError.unauthorized('Session ended');

  const shopId = typeof req.headers['x-shop-id'] === 'string' ? req.headers['x-shop-id'] : null;
  const valid = shopId && user.membershipFor(shopId) ? shopId : null;

  res.json({ ...issueTokens(user, res, { shopId: valid }), user: user.toPublic() });
});

/** POST /api/auth/logout -- bumps tokenVersion, so every device signs out. */
export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (token) {
    try {
      const payload = verifyRefreshToken(token);
      await User.updateOne({ _id: payload.sub }, { $inc: { tokenVersion: 1 } });
    } catch {
      /* already invalid */
    }
  }
  res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.json({ ok: true });
});

/** GET /api/auth/me */
export const me = asyncHandler(async (req, res) => {
  const shops = await shopsFor(req.user);
  const config = await AppConfig.load();
  res.json({
    user: req.user.toPublic(),
    shops,
    activeShopId: req.token?.shopId || activeShopId(req.user),
    announcement:
      config.announcement?.message &&
      (!config.announcement.activeUntil || config.announcement.activeUntil > new Date())
        ? config.announcement
        : null,
  });
});

/** PATCH /api/auth/me */
export const updateMe = asyncHandler(async (req, res) => {
  Object.assign(req.user, req.valid.body);
  await req.user.save();
  res.json({ user: req.user.toPublic() });
});

/** POST /api/auth/select-shop/:shopId -- mints a token bound to that shop. */
export const selectShop = asyncHandler(async (req, res) => {
  const { shopId } = req.valid.params;
  const isSuper = req.user.role === 'superadmin';
  if (!req.user.membershipFor(shopId) && !isSuper) {
    throw ApiError.forbidden('You are not in this shop');
  }
  const shop = await Shop.findById(shopId);
  if (!shop) throw ApiError.notFound('Shop not found');
  if (shop.status === 'blocked' && !isSuper) throw ApiError.forbidden('This shop is blocked');

  res.json({
    ...issueTokens(req.user, res, { shopId }),
    shop: shop.toPublic(),
    myRole: req.user.membershipFor(shopId)?.role || 'owner',
  });
});

export const _issueTokens = issueTokens;
